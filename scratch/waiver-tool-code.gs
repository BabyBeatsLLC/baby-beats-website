function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Waivers')
    .addItem('Choose from list...', 'showNamePicker')
    .addItem('Find & download by name...', 'findAndDownloadWaiver')
    .addItem('Find by name (just jump)...', 'findWaiverByName')
    .addItem('Download selected row as PDF', 'downloadSelectedRowAsPdf')
    .addToUi();
}

function getHeaderMap_(sheet) {
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var map = {};
  headers.forEach(function (header, i) {
    map[header.toString().trim().toLowerCase()] = i + 1;
  });
  return map;
}

function findColumn_(headerMap, keyword) {
  var key = Object.keys(headerMap).find(function (h) { return h.indexOf(keyword) !== -1; });
  return key ? headerMap[key] : null;
}

function findMatchingRows_(sheet, query) {
  var headerMap = getHeaderMap_(sheet);
  var firstCol = findColumn_(headerMap, 'first name');
  var lastCol = findColumn_(headerMap, 'last name');

  if (!firstCol || !lastCol) {
    throw new Error('Could not find "First name" / "Last name" columns. Check your sheet headers.');
  }

  var data = sheet.getDataRange().getValues();
  var matchRows = [];
  for (var r = 1; r < data.length; r++) {
    var full = (data[r][firstCol - 1] + ' ' + data[r][lastCol - 1]).toLowerCase();
    if (full.indexOf(query) !== -1) matchRows.push(r + 1);
  }
  return matchRows;
}

function findWaiverByName() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.prompt('Find a waiver', 'Type a first or last name:', ui.ButtonSet.OK_CANCEL);
  if (response.getSelectedButton() !== ui.Button.OK) return;

  var query = response.getResponseText().trim().toLowerCase();
  if (!query) return;

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var matchRows;
  try {
    matchRows = findMatchingRows_(sheet, query);
  } catch (e) {
    ui.alert(e.message);
    return;
  }

  if (matchRows.length === 0) {
    ui.alert('No waiver found matching "' + response.getResponseText() + '".');
    return;
  }

  var targetRow = matchRows[0];
  sheet.setActiveRange(sheet.getRange(targetRow, 1, 1, sheet.getLastColumn()));

  if (matchRows.length > 1) {
    ui.alert('Found ' + matchRows.length + ' matches. Jumped to row ' + targetRow + '. Other matching rows: ' + matchRows.slice(1).join(', '));
  }
}

function generatePdfForRow_(sheet, row) {
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var values = sheet.getRange(row, 1, 1, sheet.getLastColumn()).getValues()[0];

  var doc = DocumentApp.create('Waiver - ' + (values[1] || '') + ' ' + (values[2] || '') + ' - ' + new Date().toISOString().slice(0, 10));
  var body = doc.getBody();
  body.appendParagraph('Baby Beats LLC — Signed Waiver').setHeading(DocumentApp.ParagraphHeading.HEADING1);

  // Pull the live waiver text straight from the Form itself, so the PDF always matches
  // whatever wording is currently published, rather than a copy frozen in this script.
  try {
    var formUrl = SpreadsheetApp.getActiveSpreadsheet().getFormUrl();
    if (formUrl) {
      var form = FormApp.openByUrl(formUrl);
      var description = form.getDescription();
      if (description) {
        body.appendParagraph('Waiver Text').setHeading(DocumentApp.ParagraphHeading.HEADING2);
        description.split(/\n{2,}/).forEach(function (para) {
          var trimmed = para.trim();
          if (trimmed) body.appendParagraph(trimmed);
        });
        body.appendParagraph('');
      }
    }
  } catch (e) {
    body.appendParagraph('(Could not load the waiver text from the Form: ' + e.message + ')');
  }

  body.appendParagraph('Submitted Responses').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  for (var i = 0; i < headers.length; i++) {
    if (!headers[i]) continue;
    body.appendParagraph(headers[i] + ':').setBold(true);
    body.appendParagraph(values[i] !== '' && values[i] !== null ? values[i].toString() : '(not given)');
  }
  doc.saveAndClose();

  var docFile = DriveApp.getFileById(doc.getId());
  var pdfBlob = docFile.getAs('application/pdf');
  var folder = getOrCreateFolder_('Baby Beats Waivers');
  var pdfFile = folder.createFile(pdfBlob).setName(docFile.getName() + '.pdf');
  docFile.setTrashed(true);

  return pdfFile;
}

function findAndDownloadWaiver() {
  var ui = SpreadsheetApp.getUi();
  var response = ui.prompt('Find & download a waiver', 'Type a first or last name:', ui.ButtonSet.OK_CANCEL);
  if (response.getSelectedButton() !== ui.Button.OK) return;

  var query = response.getResponseText().trim().toLowerCase();
  if (!query) return;

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var matchRows;
  try {
    matchRows = findMatchingRows_(sheet, query);
  } catch (e) {
    ui.alert(e.message);
    return;
  }

  if (matchRows.length === 0) {
    ui.alert('No waiver found matching "' + response.getResponseText() + '".');
    return;
  }

  var targetRow = matchRows[0];
  sheet.setActiveRange(sheet.getRange(targetRow, 1, 1, sheet.getLastColumn()));

  var pdfFile = generatePdfForRow_(sheet, targetRow);

  var note = matchRows.length > 1
    ? '\n\n(' + matchRows.length + ' matches found — jumped to and downloaded the first. Other rows: ' + matchRows.slice(1).join(', ') + ')'
    : '';
  ui.alert('PDF ready: ' + pdfFile.getName() + '\n\nOpen it here:\n' + pdfFile.getUrl() + note);
}

function downloadSelectedRowAsPdf() {
  var ui = SpreadsheetApp.getUi();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var row = sheet.getActiveRange().getRow();

  if (row < 2) {
    ui.alert('Select a waiver row first (not the header row), then run this again.');
    return;
  }

  var pdfFile = generatePdfForRow_(sheet, row);
  ui.alert('PDF ready: ' + pdfFile.getName() + '\n\nOpen it here:\n' + pdfFile.getUrl());
}

function getOrCreateFolder_(name) {
  var folders = DriveApp.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(name);
}

function showNamePicker() {
  var html = HtmlService.createHtmlOutputFromFile('Dialog').setWidth(420).setHeight(320);
  SpreadsheetApp.getUi().showModalDialog(html, 'Find a waiver');
}

function getNameList() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var headerMap = getHeaderMap_(sheet);
  var firstCol = findColumn_(headerMap, 'first name');
  var lastCol = findColumn_(headerMap, 'last name');
  var dateCol = findColumn_(headerMap, 'timestamp');

  if (!firstCol || !lastCol) {
    throw new Error('Could not find "First name" / "Last name" columns.');
  }

  var data = sheet.getDataRange().getValues();
  var items = [];
  for (var r = 1; r < data.length; r++) {
    var first = data[r][firstCol - 1];
    var last = data[r][lastCol - 1];
    if (!first && !last) continue;
    var label = (first + ' ' + last).trim();
    if (dateCol) {
      var ts = data[r][dateCol - 1];
      if (ts instanceof Date) {
        label += ' — ' + Utilities.formatDate(ts, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
    }
    items.push({ row: r + 1, label: label });
  }

  items.sort(function (a, b) { return a.label.localeCompare(b.label); });
  return items;
}

function jumpToRow(row) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  sheet.setActiveRange(sheet.getRange(row, 1, 1, sheet.getLastColumn()));
  return true;
}

function downloadRowPdf(row) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var pdfFile = generatePdfForRow_(sheet, row);
  return { name: pdfFile.getName(), url: pdfFile.getUrl() };
}
