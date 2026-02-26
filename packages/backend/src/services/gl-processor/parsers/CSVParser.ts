/**
 * CSVParser
 *
 * Responsible for: Parsing CSV files into raw row arrays using header-based extraction.
 * NOT responsible for: Mapping raw rows to GL transaction structures (delegates to FileParser) or validating data (delegates to ValidationEngine).
 *
 * Key functions:
 *   - parseCSV: Reads a CSV file from disk and returns an array of header-keyed row objects.
 *
 * Dependencies: None (internal project)
 *
 * Notes: Supports multiple delimiters (comma, tab, pipe, semicolon) via auto-detection. Dynamic typing is enabled, so numeric strings are automatically converted to numbers.
 */
import * as Papa from "papaparse";
import fs from "fs";

export class CSVParser {
  static async parseCSV(filePath: string): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const fileContent = fs.readFileSync(filePath, "utf8");

      Papa.parse<any>(fileContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header) => header.trim(),
        dynamicTyping: true,
        delimitersToGuess: [",", "\t", "|", ";"],
        complete: (results) => {
          if (results.errors.length > 0) {
            reject(
              new Error(
                `CSV parsing errors: ${results.errors
                  .map((e) => e.message)
                  .join(", ")}`
              )
            );
          } else {
            resolve(results.data);
          }
        },
        error: (error: any) => {
          reject(new Error(`CSV parsing failed: ${error.message}`));
        },
      });
    });
  }
}
