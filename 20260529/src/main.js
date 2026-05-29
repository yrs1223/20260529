// Google Apps Script 程式碼

const SPREADSHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();

function doPost(e) {
  try {
    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    
    if (action === "saveEvents") {
      const sheet = spreadsheet.getSheetByName("Events");
      // 先清空原本的資料（保留第一行標頭）
      if (sheet.getLastRow() > 1) {
        sheet.deleteRows(2, sheet.getLastRow() - 1);
      }
      
      const events = requestData.data;
      if (events && events.length > 0) {
        const rows = events.map(evt => [
          evt.id || "",
          evt.summary || "",
          evt.description || "",
          evt.start || "",
          evt.end || "",
          evt.location || "",
          evt.category || ""
        ]);
        sheet.getRange(2, 1, rows.length, 7).setValues(rows);
      }
      return ContentService.createTextOutput(JSON.stringify({status: "success", message: "行程已成功儲存到 Google Sheets"}))
                           .setMimeType(ContentService.MimeType.JSON);
    }
    
    if (action === "saveCategories") {
      const sheet = spreadsheet.getSheetByName("Categories");
      sheet.clearContents();
      sheet.appendRow(["CategoryName"]); // 寫入標頭
      
      const categories = requestData.data;
      if (categories && categories.length > 0) {
        const rows = categories.map(cat => [cat]);
        sheet.getRange(2, 1, rows.length, 1).setValues(rows);
      }
      return ContentService.createTextOutput(JSON.stringify({status: "success", message: "分類已儲存"}))
                           .setMimeType(ContentService.MimeType.JSON);
    }
    
  } catch(error) {
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: error.toString()}))
                         .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    
    // 讀取行程
    const eventSheet = spreadsheet.getSheetByName("Events");
    let events = [];
    if (eventSheet && eventSheet.getLastRow() > 1) {
      const data = eventSheet.getRange(2, 1, eventSheet.getLastRow() - 1, 7).getValues();
      events = data.map(row => ({
        id: row[0],
        summary: row[1],
        description: row[2],
        start: row[3],
        end: row[4],
        location: row[5],
        category: row[6]
      }));
    }
    
    // 讀取分類
    const catSheet = spreadsheet.getSheetByName("Categories");
    let categories = [];
    if (catSheet && catSheet.getLastRow() > 1) {
      const data = catSheet.getRange(2, 1, catSheet.getLastRow() - 1, 1).getValues();
      categories = data.map(row => row[0]);
    }
    
    const result = {
      events: events,
      categories: categories
    };
    
    return ContentService.createTextOutput(JSON.stringify(result))
                         .setMimeType(ContentService.MimeType.JSON);
                         
  } catch(error) {
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: error.toString()}))
                         .setMimeType(ContentService.MimeType.JSON);
  }
}