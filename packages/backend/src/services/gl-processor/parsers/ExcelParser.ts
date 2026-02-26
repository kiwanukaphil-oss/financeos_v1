/**
 * ExcelParser
 *
 * Responsible for: Parsing Excel files (.xlsx, .xls) into raw row arrays using header-based extraction.
 * NOT responsible for: Mapping raw rows to GL transaction structures (delegates to FileParser) or validating data (delegates to ValidationEngine).
 *
 * Key functions:
 *   - parseExcel: Reads an Excel file and returns an array of header-keyed row objects from the first worksheet.
 *
 * Dependencies: None (internal project)
 *
 * Notes: Uses raw: false to get formatted string values (like CSV) instead of raw Date objects, avoiding timezone issues entirely. Only reads the first worksheet.
 */
import * as XLSX from "xlsx";

export class ExcelParser {
  static async parseExcel(filePath: string): Promise<any[]> {
    try {
      // Read Excel file - dates will be returned as formatted strings, not Date objects
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new Error("Excel file contains no worksheets");
      }

      const worksheet = workbook.Sheets[sheetName];

      // Use raw: false to get formatted string values (like CSV does)
      // This avoids Date object timezone issues entirely
      const jsonData = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
        raw: false, // Get formatted strings, not raw values
      });

      if (jsonData.length < 2) {
        throw new Error(
          "Excel file must contain at least a header row and one data row"
        );
      }

      const headers = jsonData[0] as string[];
      const dataRows = jsonData.slice(1);

      return dataRows
        .map((row: any) => {
          const obj: any = {};
          headers.forEach((header, index) => {
            const value = (row as any[])[index];
            obj[header.trim()] = value !== undefined && value !== null ? value : "";
          });
          return obj;
        })
        .filter((row: any) => {
          return Object.values(row).some((val) => val !== "");
        });
    } catch (error) {
      throw new Error(
        `Excel parsing failed: ${
          error instanceof Error ? error.message : "Unknown error"
        }`
      );
    }
  }
}
