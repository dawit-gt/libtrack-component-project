import { IsInt } from 'class-validator';

export class AdjustCopiesDto {
  @IsInt()
  delta!: number;
}
