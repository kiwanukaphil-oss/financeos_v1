/**
 * FileParser
 *
 * Responsible for: Routing file parsing to the correct format-specific parser and mapping raw rows to GLTransactionRow structures using the active GL upload template.
 * NOT responsible for: Low-level CSV/Excel parsing (delegates to CSVParser/ExcelParser) or validating the mapped data (delegates to ValidationEngine).
 *
 * Key functions:
 *   - parseFile: Detects file type, delegates to the correct parser, and transforms raw rows into GLTransactionRow objects.
 *   - transformToGLTransactions: Maps raw parsed data to the GLTransactionRow structure based on template column definitions.
 *
 * Dependencies: CSVParser, ExcelParser, types/interfaces, utils/StringUtils, utils/AmountUtils
 *
 * Notes: Column matching uses case-insensitive substring matching between template headers and file headers. The active GLUploadTemplate from the database drives which columns are required vs. optional.
 */
import path from "path";
import fs from "fs";
import { PrismaClient } from "@prisma/client";
import { CSVParser } from "./CSVParser";
import { ExcelParser } from "./ExcelParser";
import { GLTransactionRow } from "../types/interfaces";
import { StringUtils } from "../utils/StringUtils";
import { AmountUtils } from "../utils/AmountUtils";
import { JsonArray, JsonObject } from "@prisma/client/runtime/library";
import { loggers } from '../../../utils/logger';

const log = loggers.gl;

export class FileParser {
  constructor(private prisma: PrismaClient) {}

  /**
   * Parse Excel or CSV file according to our template structure
   */
  async parseFile(
    filePath: string,
    fileName: string
  ): Promise<GLTransactionRow[]> {
    const fileExtension = path.extname(fileName).toLowerCase();

    log.info({
      fileName,
      fileExtension,
      filePath,
      fileSize: fs.existsSync(filePath) ? fs.statSync(filePath).size : 'FILE NOT FOUND',
    }, 'Parsing file');

    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    let rawData: any[];

    if (fileExtension === ".csv") {
      rawData = await CSVParser.parseCSV(filePath);
    } else if ([".xlsx", ".xls"].includes(fileExtension)) {
      rawData = await ExcelParser.parseExcel(filePath);
    } else {
      throw new Error(
        `Unsupported file type: ${fileExtension}. Only Excel (.xlsx, .xls) and CSV files are supported.`
      );
    }

    // Fetch the active template to get column specifications
    const template = await this.prisma.gLUploadTemplate.findFirst({
      where: { isActive: true, isCurrentVersion: true },
    });

    if (!template) {
      throw new Error(
        "No active GL upload template found. Please configure one."
      );
    }

    // Corrected logic to ensure we only get a string array from JSON
    const requiredColumns = (template.requiredColumns as JsonArray)
      .map((c) => (c as JsonObject).name)
      .filter((name): name is string => typeof name === "string");
    const optionalColumns = (template.optionalColumns as JsonArray)
      .map((c) => (c as JsonObject).name)
      .filter((name): name is string => typeof name === "string");
    const allColumns = [...requiredColumns, ...optionalColumns];

    // Transform raw data to our GLTransactionRow structure using the template
    return this.transformToGLTransactions(rawData, allColumns);
  }

  /**
   * Transform raw parsed data to our GLTransactionRow structure
   */
  private transformToGLTransactions(
    rawData: any[],
    templateHeaders: string[]
  ): GLTransactionRow[] {
    return rawData.map((row, index) => {
      const rowNumber = index + 2; // +2 because index is 0-based and we have header row

      const mappedRow: { [key: string]: any } = {};
      templateHeaders.forEach((templateHeader) => {
        // Find the column in the raw row that matches the template header
        // This logic is a placeholder. A more robust solution would handle synonyms.
        const rawHeader = Object.keys(row).find((key) =>
          key.toLowerCase().includes(templateHeader.toLowerCase())
        );
        if (rawHeader) {
          mappedRow[templateHeader] = row[rawHeader];
        }
      });

      return {
        // Required fields (exact names from our template)
        date: StringUtils.cleanString(mappedRow["Date"]),
        accountCode: StringUtils.cleanString(mappedRow["Account Code"]),
        accountName: StringUtils.cleanString(mappedRow["Account Name"]),
        description: StringUtils.cleanString(mappedRow["Description"]),
        debitAmount: AmountUtils.parseAmount(mappedRow["Debit Amount"]),
        creditAmount: AmountUtils.parseAmount(mappedRow["Credit Amount"]),
        reference: StringUtils.cleanString(mappedRow["Reference"]),

        // Optional fields - check both with and without "(Optional)" suffix
        department:
          StringUtils.cleanString(mappedRow["Department (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Department"]) ||
          undefined,
        projectCode:
          StringUtils.cleanString(mappedRow["Project Code (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Project Code"]) ||
          undefined,
        notes:
          StringUtils.cleanString(mappedRow["Notes (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Notes"]) ||
          undefined,

        // Classification Override Fields (Phase 2+)
        expenseFunction:
          StringUtils.cleanString(mappedRow["Expense Function (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Expense Function"]) ||
          undefined,
        revenueType:
          StringUtils.cleanString(mappedRow["Revenue Type (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Revenue Type"]) ||
          undefined,
        businessSegment:
          StringUtils.cleanString(mappedRow["Business Segment (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Business Segment"]) ||
          undefined,
        costCenter:
          StringUtils.cleanString(mappedRow["Cost Center (Optional)"]) ||
          StringUtils.cleanString(mappedRow["Cost Center"]) ||
          undefined,

        // Internal processing
        rowNumber,
      };
    });
  }
}
