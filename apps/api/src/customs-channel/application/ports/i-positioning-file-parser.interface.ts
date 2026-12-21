import type { Either } from '@core/types';
import type { ErrorData } from '@core/errors';

export interface ParsedPositioningFile {
  siglas: string[];
  warnings: string[];
}

export interface IPositioningFileParser {
  extractSiglas(fileName: string, contentBase64: string): Either<ErrorData, ParsedPositioningFile>;
}
