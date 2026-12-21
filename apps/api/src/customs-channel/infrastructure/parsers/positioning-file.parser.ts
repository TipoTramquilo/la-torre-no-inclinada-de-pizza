import { inflateRawSync, inflateSync } from 'node:zlib';
import { Injectable } from '@nestjs/common';
import { Either } from '@core/types';
import { AppErrorFactory, createApplicationContext } from '@core/errors';
import type { ErrorData } from '@core/errors';
import { APPLICATION_ERROR_MESSAGES } from '@core/errors/contracts/application/application-error-messages';
import type {
  IPositioningFileParser,
  ParsedPositioningFile,
} from '../../application/ports/i-positioning-file-parser.interface';

const SIGLAS_REGEX = /\b[A-Z]{4}\d{6,7}\b/g;

function extractUniqueSiglas(text: string): string[] {
  const matches = text.toUpperCase().match(SIGLAS_REGEX) ?? [];
  return [...new Set(matches)];
}

/**
 * Lee entradas XML relevantes de un contenedor ZIP (.xlsx) sin dependencias externas.
 * Soporta compresión STORE (0) y DEFLATE (8).
 */
function extractTextFromXlsx(buffer: Buffer): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  const chunks: string[] = [];
  let offset = 0;

  while (offset + 30 <= buffer.length) {
    // Local file header signature: 0x04034b50
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }

    const flags = buffer.readUInt16LE(offset + 6);
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    let compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraFieldLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLength + extraFieldLength;

    if (dataStart > buffer.length) {
      warnings.push('Estructura ZIP truncada detectada en el archivo Excel.');
      break;
    }

    const entryName = buffer.subarray(nameStart, nameStart + fileNameLength).toString('utf8');

    // Si usa data descriptor (bit 3) y compressedSize === 0, buscamos el siguiente header o central dir
    if ((flags & 0x08) !== 0 && compressedSize === 0) {
      const nextLocal = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      const nextCentral = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), dataStart);
      const candidates = [nextLocal, nextCentral].filter((i) => i !== -1);
      const nextPos = candidates.length > 0 ? Math.min(...candidates) : buffer.length;
      // Si hay data descriptor (12 o 16 bytes antes del siguiente header), restamos 16 si empieza con 0x08074b50
      let endPos = nextPos;
      if (endPos - 16 >= dataStart && buffer.readUInt32LE(endPos - 16) === 0x08074b50) {
        endPos -= 16;
      } else if (endPos - 12 >= dataStart) {
        endPos -= 12;
      }
      compressedSize = Math.max(0, endPos - dataStart);
      offset = nextPos;
    } else {
      offset = dataStart + compressedSize;
    }

    const isRelevantXml =
      entryName === 'xl/sharedStrings.xml' ||
      (entryName.startsWith('xl/worksheets/sheet') && entryName.endsWith('.xml'));

    if (!isRelevantXml || compressedSize === 0) {
      continue;
    }

    const compressedSlice = buffer.subarray(dataStart, dataStart + compressedSize);
    try {
      let xmlContent = '';
      if (compressionMethod === 0) {
        xmlContent = compressedSlice.toString('utf8');
      } else if (compressionMethod === 8) {
        xmlContent = inflateRawSync(compressedSlice).toString('utf8');
      } else {
        warnings.push(`Método de compresión no soportado (${compressionMethod}) en ${entryName}.`);
        continue;
      }
      // Extraer contenido textual de etiquetas XML (<t>, <v>, etc.)
      chunks.push(xmlContent.replaceAll(/<[^>]+>/g, ' '));
    } catch {
      warnings.push(`No se pudo descomprimir la hoja/tabla "${entryName}" del archivo Excel.`);
    }
  }

  return { text: chunks.join('\n'), warnings };
}

/**
 * Extrae texto de streams FlateDecode y literales PDF `( ... )`.
 * Si es un PDF escaneado (solo imágenes), devuelve texto vacío y advertencia explícita.
 */
function extractTextFromPdf(buffer: Buffer): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  const rawLatin1 = buffer.toString('latin1');
  const extractedParts: string[] = [rawLatin1];

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null = streamRegex.exec(rawLatin1);
  while (match !== null) {
    const streamRaw = Buffer.from(match[1], 'latin1');
    try {
      const inflated = inflateSync(streamRaw).toString('latin1');
      extractedParts.push(inflated);
    } catch {
      // Streams no comprimidos con FlateDecode o streams de imagen: se ignoran sin fallar
    }
    match = streamRegex.exec(rawLatin1);
  }

  const combined = extractedParts.join('\n');
  // Decodificar hex strings PDF (<484C5855...>) usados por pdf-lib, Word y generadores PDF modernos
  const decodedHex: string[] = [];
  const hexRegex = /<([0-9A-Fa-f]{8,})>/g;
  let hexMatch: RegExpExecArray | null = hexRegex.exec(combined);
  while (hexMatch !== null) {
    const hex = hexMatch[1];
    if (hex.length % 2 === 0) {
      const ascii = Buffer.from(hex, 'hex').toString('latin1');
      decodedHex.push(ascii);
      // Soporte para UTF-16BE (2 bytes por carácter)
      if (hex.length % 4 === 0 && ascii.includes('\u0000')) {
        decodedHex.push(ascii.replaceAll('\u0000', ''));
      }
    }
    hexMatch = hexRegex.exec(combined);
  }

  // Normalizar literales PDF entre paréntesis para recuperar siglas limpias
  const unescaped = `${combined}\n${decodedHex.join('\n')}`.replaceAll(/\\([()\\])/g, '$1');
  const siglasFound = extractUniqueSiglas(unescaped);

  if (siglasFound.length === 0) {
    warnings.push(
      'El PDF no contiene texto seleccionable con siglas de contenedores (posible PDF escaneado que requiere OCR).',
    );
  }

  return { text: unescaped, warnings };
}

@Injectable()
export class PositioningFileParser implements IPositioningFileParser {
  public extractSiglas(
    fileName: string,
    contentBase64: string,
  ): Either<ErrorData, ParsedPositioningFile> {
    const lowerName = fileName.trim().toLowerCase();
    const cleanedBase64 = contentBase64.includes(',')
      ? contentBase64.slice(contentBase64.indexOf(',') + 1)
      : contentBase64;

    let buffer: Buffer;
    try {
      buffer = Buffer.from(cleanedBase64, 'base64');
    } catch {
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('importPositioningFile', {
            resourceType: 'Positioning',
          }),
          { contentBase64: APPLICATION_ERROR_MESSAGES.POSITIONING_FILE_UNPROCESSABLE },
        ),
      );
    }

    if (buffer.length === 0) {
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('importPositioningFile', {
            resourceType: 'Positioning',
          }),
          { contentBase64: APPLICATION_ERROR_MESSAGES.POSITIONING_FILE_UNPROCESSABLE },
        ),
      );
    }

    let text = '';
    let warnings: string[] = [];

    if (lowerName.endsWith('.xlsx')) {
      const parsed = extractTextFromXlsx(buffer);
      text = parsed.text;
      warnings = parsed.warnings;
    } else if (lowerName.endsWith('.pdf') || buffer.subarray(0, 4).toString('ascii') === '%PDF') {
      const parsed = extractTextFromPdf(buffer);
      text = parsed.text;
      warnings = parsed.warnings;
    } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
      text = buffer.toString('utf8');
    } else {
      // Intento de lectura genérica + advertencia de formato no estándar
      text = buffer.toString('utf8');
      warnings.push(
        `Extensión de archivo no estándar ("${fileName}"). Se intentó extracción de texto plano.`,
      );
    }

    const siglas = extractUniqueSiglas(text);
    if (siglas.length === 0) {
      const detail =
        warnings.length > 0
          ? `${APPLICATION_ERROR_MESSAGES.POSITIONING_FILE_UNPROCESSABLE} (${warnings[0]})`
          : APPLICATION_ERROR_MESSAGES.POSITIONING_FILE_UNPROCESSABLE;
      return Either.left(
        AppErrorFactory.validation(
          createApplicationContext('importPositioningFile', {
            resourceType: 'Positioning',
          }),
          { file: detail },
        ),
      );
    }

    return Either.right({ siglas, warnings });
  }
}
