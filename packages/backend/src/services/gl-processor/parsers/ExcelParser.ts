// services/gl-processor/parsers/ExcelParser.ts
import * as XLSX from "xlsx";

export class ExcelParser {
  static async parseExcel(filePath: string): Promise<any[]> {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0]; // Use first sheet

      if (!sheetName) {
        throw new Error("Excel file contains no worksheets");
      }

      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
        raw: false, // Get formatted values for dates
      });

      if (jsonData.length < 2) {
        throw new Error(
          "Excel file must contain at least a header row and one data row"
        );
      }

      // Convert to objects using first row as headers
      const headers = jsonData[0] as string[];
      const dataRows = jsonData.slice(1);

      return dataRows
        .map((row: any) => {
          const obj: any = {};
          headers.forEach((header, index) => {
            obj[header.trim()] = (row as any[])[index] || "";
          });
          return obj;
        })
        .filter((row: any) => {
          // Filter out empty rows - a row is empty if all values are empty strings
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
