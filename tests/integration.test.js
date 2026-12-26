'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const ExcelJS = require('exceljs');

const AUTH_URL = process.env.AUTH_URL || 'http://localhost:3001';
const CATALOGUE_URL = process.env.CATALOGUE_URL || 'http://localhost:3002';
const BORROWING_URL = process.env.BORROWING_URL || 'http://localhost:3003';
const NOTIFICATION_URL = process.env.NOTIFICATION_URL || 'http://localhost:3004';
const REPORTS_URL = process.env.REPORTS_URL || 'http://localhost:3005';

const CONTRACTS_DIR = path.resolve(__dirname, '..', 'contracts');

function loadContractSchema(filename, schemaName) {
  const fullPath = path.join(CONTRACTS_DIR, filename);
  const spec = yaml.load(fs.readFileSync(fullPath, 'utf8'));
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);

  const schemas = spec.components?.schemas || {};
  for (const [name, schema] of Object.entries(schemas)) {
    ajv.addSchema(schema, `#/components/schemas/${name}`);
  }

  const validate = ajv.getSchema(`#/components/schemas/${schemaName}`);
  assert.ok(validate, `Schema ${schemaName} not found in ${filename}`);
  return (data) => {
    const valid = validate(data);
    assert.equal(
      valid,
      true,
      `Contract validation failed for ${filename} (${schemaName}): ${ajv.errorsText(validate.errors)}`,
    );
  };
}

const validateLoginResponse = loadContractSchema('openapi-auth.yaml', 'LoginResponse');
const validateVerifyResponse = loadContractSchema('openapi-auth.yaml', 'VerifyResponse');
const validateBook = loadContractSchema('openapi-catalogue.yaml', 'Book');
const validateLoan = loadContractSchema('openapi-borrowing.yaml', 'Loan');
const validateNotification = loadContractSchema('openapi-notification.yaml', 'Notification');
const validateLoanReport = loadContractSchema('openapi-reports.yaml', 'LoanReportResponse');

async function jsonFetch(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, headers: res.headers, body };
}

async function loginAs(email, password = 'Pass123!') {
  const res = await jsonFetch(`${AUTH_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.body)}`);
  validateLoginResponse(res.body);
  return res.body;
}

async function pollForNotification(token, predicate, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await jsonFetch(`${NOTIFICATION_URL}/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    const match = res.body.find(predicate);
    if (match) {
      validateNotification(match);
      return match;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  assert.fail('Timed out waiting for expected notification in C4');
}

test('Health checks: all 5 backend services return 200', async () => {
  const services = [
    { name: 'auth', url: `${AUTH_URL}/health` },
    { name: 'catalogue', url: `${CATALOGUE_URL}/health` },
    { name: 'borrowing', url: `${BORROWING_URL}/health` },
    { name: 'notification', url: `${NOTIFICATION_URL}/health` },
    { name: 'reports', url: `${REPORTS_URL}/health` },
  ];

  for (const svc of services) {
    const res = await jsonFetch(svc.url);
    assert.equal(res.status, 200, `${svc.name} /health did not return 200`);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.service, svc.name);
  }
});

test('Scenario A, B & C: End-to-end borrowing, notifications, return, and reports', async () => {
  // Login as student1, student2, and librarian
  const student1 = await loginAs('student1@libtrack.edu');
  const student2 = await loginAs('student2@libtrack.edu');
  const librarian = await loginAs('librarian@libtrack.edu');

  // Verify token contract on C1
  const verifyRes = await jsonFetch(`${AUTH_URL}/auth/verify`, {
    headers: { Authorization: `Bearer ${student1.accessToken}` },
  });
  assert.equal(verifyRes.status, 200);
  validateVerifyResponse(verifyRes.body);

  // Scenario A: student1 searches catalogue and borrows an available book
  const searchRes = await jsonFetch(`${CATALOGUE_URL}/books?search=Clean`, {
    headers: { Authorization: `Bearer ${student1.accessToken}` },
  });
  assert.equal(searchRes.status, 200);
  assert.ok(Array.isArray(searchRes.body) && searchRes.body.length > 0);
  searchRes.body.forEach(validateBook);

  const targetBook = searchRes.body.find((b) => b.availableCopies > 0);
  assert.ok(targetBook, 'Expected at least one available book matching "Clean"');
  const initialCopies = targetBook.availableCopies;

  const borrowRes = await jsonFetch(`${BORROWING_URL}/loans`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${student1.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookId: targetBook.id }),
  });
  assert.equal(borrowRes.status, 201, `Borrow failed: ${JSON.stringify(borrowRes.body)}`);
  validateLoan(borrowRes.body);
  const createdLoan = borrowRes.body;

  // Verify copy count decremented by 1 in C2
  const afterBorrowBook = await jsonFetch(`${CATALOGUE_URL}/books/${targetBook.id}`, {
    headers: { Authorization: `Bearer ${student1.accessToken}` },
  });
  assert.equal(afterBorrowBook.status, 200);
  validateBook(afterBorrowBook.body);
  assert.equal(afterBorrowBook.body.availableCopies, initialCopies - 1);

  // Verify LoanCreated notification appears for student1 only
  const createdNotif = await pollForNotification(
    student1.accessToken,
    (n) => n.loanId === createdLoan.id && n.type === 'LOAN_CREATED',
  );
  assert.equal(createdNotif.userId, student1.user.id);

  // Verify student2 cannot see student1's notification
  const student2Notifs = await jsonFetch(`${NOTIFICATION_URL}/notifications`, {
    headers: { Authorization: `Bearer ${student2.accessToken}` },
  });
  assert.equal(student2Notifs.status, 200);
  const leaked = student2Notifs.body.find((n) => n.loanId === createdLoan.id);
  assert.equal(leaked, undefined, 'student1 notification leaked to student2');

  // Scenario B: Borrowing a 0-copy book fails with 400
  const allBooksRes = await jsonFetch(`${CATALOGUE_URL}/books`, {
    headers: { Authorization: `Bearer ${student1.accessToken}` },
  });
  assert.equal(allBooksRes.status, 200);
  const outOfStockBook = allBooksRes.body.find((b) => b.availableCopies === 0);
  assert.ok(outOfStockBook, 'Expected a seeded 0-copy book for Scenario B');

  const outOfStockLoanRes = await jsonFetch(`${BORROWING_URL}/loans`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${student1.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ bookId: outOfStockBook.id }),
  });
  assert.equal(outOfStockLoanRes.status, 400);

  // Librarian marks loan returned
  const returnRes = await jsonFetch(
    `${BORROWING_URL}/loans/${createdLoan.id}/return`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${librarian.accessToken}` },
    },
  );
  assert.equal(returnRes.status, 200);
  validateLoan(returnRes.body);
  assert.equal(returnRes.body.status, 'RETURNED');

  // Verify copy count incremented back to initialCopies in C2
  const afterReturnBook = await jsonFetch(`${CATALOGUE_URL}/books/${targetBook.id}`, {
    headers: { Authorization: `Bearer ${student1.accessToken}` },
  });
  assert.equal(afterReturnBook.status, 200);
  assert.equal(afterReturnBook.body.availableCopies, initialCopies);

  // Verify LoanReturned notification appears for student1
  const returnedNotif = await pollForNotification(
    student1.accessToken,
    (n) => n.loanId === createdLoan.id && n.type === 'LOAN_RETURNED',
  );
  assert.equal(returnedNotif.userId, student1.user.id);

  // Scenario C: Reports JSON, Excel export, and PDF export
  const reportRes = await jsonFetch(`${REPORTS_URL}/reports/loans`, {
    headers: { Authorization: `Bearer ${librarian.accessToken}` },
  });
  assert.equal(reportRes.status, 200);
  validateLoanReport(reportRes.body);
  assert.ok(reportRes.body.loans.some((l) => l.id === createdLoan.id));

  const excelRes = await fetch(`${REPORTS_URL}/reports/loans/export?format=excel`, {
    headers: { Authorization: `Bearer ${librarian.accessToken}` },
  });
  assert.equal(excelRes.status, 200);
  assert.match(
    excelRes.headers.get('content-type') || '',
    /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/,
  );
  const excelBuffer = Buffer.from(await excelRes.arrayBuffer());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(excelBuffer);
  const sheet = workbook.getWorksheet('LibTrack Loan Report');
  assert.ok(sheet, 'Expected worksheet "LibTrack Loan Report"');
  assert.equal(sheet.getCell('A1').value, 'LibTrack Loan Report');

  // Data rows start at row 5 (rows 1-4 are title, filter summary, spacer, header)
  const exportedDataRows = Math.max(0, sheet.rowCount - 4);
  assert.equal(exportedDataRows, reportRes.body.loans.length);

  const pdfRes = await fetch(`${REPORTS_URL}/reports/loans/export?format=pdf`, {
    headers: { Authorization: `Bearer ${librarian.accessToken}` },
  });
  assert.equal(pdfRes.status, 200);
  assert.match(pdfRes.headers.get('content-type') || '', /application\/pdf/);
  const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
  assert.equal(pdfBuffer.subarray(0, 4).toString('utf8'), '%PDF');
});
