/**
 * TemplateService
 *
 * Responsible for: Generating downloadable Excel file templates for data import features.
 * NOT responsible for: Parsing uploaded files (handled by gl-processor parsers) or validating
 *                      imported data (handled by ValidationEngine).
 *
 * Key functions:
 *   - generateGLTemplateBuffer: Creates a multi-sheet XLSX workbook with instructions and example GL data.
 *
 * Dependencies: (none -- standalone utility using xlsx library)
 *
 * Notes: The template includes 14 columns (7 required, 7 optional) with realistic example data.
 *        Currently only supports GL Upload templates; additional template types can be added as
 *        static methods on this class.
 */
import * as XLSX from "xlsx";
export class TemplateService {
  /**
   * Generates the standard GL Upload Excel template as a buffer.
   * This method creates a multi-sheet workbook with instructions and a data entry sheet.
   * @returns A Buffer containing the Excel file data.
   */
  public static generateGLTemplateBuffer(): Buffer {
    // Define the columns for the GL data sheet based on requirements
    const headers = [
      "Date",
      "Account Code",
      "Account Name",
      "Description",
      "Debit Amount",
      "Credit Amount",
      "Reference",
      // Optional columns
      "Department (Optional)",
      "Project Code (Optional)",
      "Notes (Optional)",
      // Optional classification override columns
      "Expense Function (Optional)",
      "Revenue Type (Optional)",
      "Business Segment (Optional)",
      "Cost Center (Optional)",
    ];

    // Create a dedicated sheet for instructions
    const instructions = [
      ["FinanceOS GL Upload Template"],
      ["Version 1.0"],
      [],
      [
        'Please fill in your data on the "GL Data" sheet. All columns are required unless marked as (Optional).',
      ],
      [
        "Date format should be DD/MM/YYYY or a similar standard Excel date format.",
      ],
      [
        "Provide either a Debit Amount or a Credit Amount for each line, but not both.",
      ],
      [
        'The Reference column should be used to group all lines of a single journal entry (e.g., all lines for JV001 should have "JV001" as the reference).',
      ],
      [
        "The optional classification columns (e.g., Expense Function) can be used to override account-level defaults for specific transactions.",
      ],
      [],
    ];

    // Provide clear, realistic example data
    const exampleData = [
      {
        Date: "01/08/2025",
        "Account Code": "6100",
        "Account Name": "Marketing Expenses",
        Description: "Social media campaign for Q3",
        "Debit Amount": 5000,
        "Credit Amount": 0,
        Reference: "JE-2025-001",
        "Department (Optional)": "Marketing",
        "Project Code (Optional)": "MKTG-Q3-25",
        "Notes (Optional)": "Invoice #INV-12345 from Creative Inc.",
        "Expense Function (Optional)": "S&M",
        "Revenue Type (Optional)": "",
        "Business Segment (Optional)": "",
        "Cost Center (Optional)": "",
      },
      {
        Date: "01/08/2025",
        "Account Code": "2100",
        "Account Name": "Accounts Payable",
        Description: "To record invoice for social media campaign",
        "Debit Amount": 0,
        "Credit Amount": 5000,
        Reference: "JE-2025-001",
        "Department (Optional)": "",
        "Project Code (Optional)": "",
        "Notes (Optional)": "",
        "Expense Function (Optional)": "",
        "Revenue Type (Optional)": "",
        "Business Segment (Optional)": "",
        "Cost Center (Optional)": "",
      },
    ];

    // Create the worksheets
    const ws_instructions = XLSX.utils.aoa_to_sheet(instructions);
    const ws_data = XLSX.utils.json_to_sheet(exampleData, { header: headers });

    // Set column widths for better readability on the data sheet
    ws_data["!cols"] = headers.map((header) => ({ wch: header.length + 8 }));
    ws_instructions["!cols"] = [{ wch: 100 }];

    // Create a new workbook and append the sheets
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws_instructions, "Instructions");
    XLSX.utils.book_append_sheet(wb, ws_data, "GL Data");

    // Write the workbook to a buffer in memory
    return XLSX.write(wb, { bookType: "xlsx", type: "buffer" });
  }
}
