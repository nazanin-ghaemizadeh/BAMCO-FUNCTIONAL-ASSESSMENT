(() => {
  'use strict';
  // Use the template order for fields that exist in the live bank.
  const headers = [
    'شماره', 'شاخص', 'زیرشاخص', 'ردیف', 'آزمون', 'رده خودرو', 'نوع بدنه',
    'قوای محرکه', 'گیربکس', 'سیستم محرک', 'پروفایل/شرایط آزمون', 'حالت بار', 'روش سنجش',
    'وضعیت تأیید', 'وضعیت', 'محل نمایش', 'نوع جاده', 'روزهای قابلیت رانندگی', 'تناوب اجرا در دوام',
    'شناسه سؤال', 'کد آزمون'
  ];
  const review = ['تأیید نهایی', 'در انتظار تأیید'];
  const activity = ['فعال', 'غیرفعال'];
  const placements = {comprehensive:'ارزیابی جامع', drive:'قابلیت رانندگی', durability:'دوام عملکردی', supplementary:'استاتیک'};
  const join = values => [...new Set(values || [])].join(' / ');
  const fill = argb => ({type:'pattern', pattern:'solid', fgColor:{argb}});

  function sheet(book, name, titles, widths, xSplit = 0) {
    const ws = book.addWorksheet(name, {
      views:[{rightToLeft:true, showGridLines:false, state:'frozen', xSplit, ySplit:1}],
      pageSetup:{orientation:'landscape', fitToPage:true, fitToWidth:name === 'Criteria' ? 3 : 1,
        fitToHeight:0, printTitlesRow:'1:1'}
    });
    ws.columns = widths.map(width => ({width}));
    append(ws, titles, 'header');
    return ws;
  }

  function append(ws, values, kind) {
    const row = ws.addRow(values);
    const header = kind === 'header', total = kind === 'total';
    const bg = header ? 'FF1F4E78' : total ? 'FFD9E9F7' : row.number % 2 ? 'FFF1F6FA' : 'FFFFFFFF';
    let lines = 1;
    row.eachCell({includeEmpty:true}, (cell, col) => {
      const value = typeof cell.value === 'string' ? cell.value : '';
      const latin = /[a-z]/i.test(value) && !/[\u0600-\u06ff]/.test(value);
      const width = ws.getColumn(col).width;
      const lineCount = value.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / (width * .84))), 0);
      lines = Math.max(lines, lineCount);
      cell.font = {name:latin ? 'Times New Roman' : 'B Nazanin', size:latin ? 11 : 12,
        bold:header || total, color:{argb:header ? 'FFFFFFFF' : 'FF173A53'}};
      cell.alignment = {vertical:'middle', horizontal:!header && width >= 40 && !latin ? 'right' : 'center',
        readingOrder:latin ? 'ltr' : 'rtl', wrapText:true};
      cell.fill = fill(bg);
      cell.border = {bottom:{style:'thin', color:{argb:'FFDAE5ED'}}};
    });
    row.height = header ? 36 : Math.min(409, Math.max(ws.name === 'Criteria' ? 40 : 25, lines * 19 + 6));
    return row;
  }

  function colorRow(row, cat) {
    const theme = window.BAMCO_QUESTION_BANK?.criterionTheme(cat) || {ink:'315F9A',tint:'EAF1FB'};
    row.eachCell({includeEmpty:true},cell=>{
      cell.fill = fill('FF'+theme.tint);
      cell.font = {...cell.font,color:{argb:'FF'+theme.ink}};
      cell.border = {bottom:{style:'hair',color:{argb:'FFD7E0E5'}}};
    });
    row.getCell(1).border = {right:{style:'medium',color:{argb:'FF'+theme.ink}},bottom:{style:'hair',color:{argb:'FFD7E0E5'}}};
  }

  function finishTypography(book) {
    // Rich-text runs preserve both fonts inside bilingual cells without changing their text.
    for (const ws of book.worksheets) ws.eachRow(row=>row.eachCell(cell=>{
      if (typeof cell.value !== 'string' || !/[\u0600-\u06ff]/.test(cell.value) || !/[a-z]/i.test(cell.value)) return;
      const parts = cell.value.split(/([A-Za-z][A-Za-z0-9 _./()+%:−–-]*)/g).filter(Boolean);
      cell.value = {richText:parts.map(text=>({text,font:{...cell.font,name:/[a-z]/i.test(text)?'Times New Roman':'B Nazanin'}}))};
    }));
  }

  function dropdowns(list, criteria, tests, driveDays) {
    // Include each saved combination alongside the individual options.
    const cols = ['F','G','H','I','J','L','N','O'];
    const vehicles = key => tests.flatMap(test => test.vehicle?.[key] || []);
    const options = [vehicles('cls'),vehicles('body'),vehicles('power'),vehicles('gear'),vehicles('drive'),
      tests.flatMap(test => test.loadConditions || []),review,activity];
    const columns = cols.map((key, index) => {
      const source = criteria.getColumn(key);
      const choices = [...new Set([...options[index], ...source.values.slice(2)])]
        .filter(value => value != null && value !== '');
      if (!choices.length) return choices;
      const letter = list.getColumn(index + 1).letter;
      const range = '$' + letter + '$2:$' + letter + '$' + (choices.length + 1);
      const validation = {type:'list', allowBlank:true, formulae:[`INDIRECT("'DropDown List'!${range}")`]};
      criteria.dataValidations.add(key + '2:' + key + criteria.rowCount, validation);
      return choices;
    });
    if (driveDays.length) columns.push(driveDays.map((_, i) => i + 1), driveDays.map(day => day.type || ''));
    const rows = Math.max(...columns.map(column => column.length));
    for (let i = 0; i < rows; i++) append(list, columns.map(column => column[i] ?? null));
  }

  function summaries(groups, numbers, summary, count) {
    // Comparisons use cell references so that long names and literal * and ? in
    // user-defined subcriteria are counted without COUNTIF wildcard expansion.
    const last = count + 1;
    for (const [cat, group] of groups) {
      const firstRow = summary.rowCount + 1;
      for (const [sub, quantity] of group.subs) {
        const r = summary.rowCount + 1;
        const formula = `SUMPRODUCT(EXACT(Criteria!$B$2:$B$${last},B${r})*EXACT(Criteria!$C$2:$C$${last},C${r}))`;
        colorRow(append(summary, [group.number, cat, sub, {formula, result:quantity}]), cat);
      }
      if (summary.rowCount > firstRow) summary.mergeCells(firstRow,1,summary.rowCount,1);
    }
    const end = summary.rowCount;
    for (const [cat, group] of groups) {
      const r = numbers.rowCount + 1;
      colorRow(append(numbers, [cat,
        {formula:`SUMPRODUCT(--EXACT(Summary!$B$2:$B$${end},A${r}))`, result:group.subs.size},
        {formula:`SUMPRODUCT(--EXACT(Criteria!$B$2:$B$${last},A${r}))`, result:group.count}]), cat);
    }
    append(numbers, ['جمع', {formula:`SUM(B2:B${numbers.rowCount})`, result:end - 1},
      {formula:`SUM(C2:C${numbers.rowCount})`, result:count}], 'total');
    append(summary, [null,'جمع',null,{formula:`SUM(D2:D${end})`, result:count}], 'total');
  }

  function build(Excel, tests, {driveDays = []} = {}) {
    if (!tests.length) throw new Error('Empty question bank selection');
    const book = new Excel.Workbook();
    book.creator = 'BAMCO';
    book.title = 'بانک سؤالات ارزیابی عملکرد خودرو';
    book.calcProperties.fullCalcOnLoad = true;
    const criteria = sheet(book, 'Criteria', headers,
      [10,27,42,10,66,15,32,28,23,24,80,32,78,22,15,34,32,32,45,38,19], 2);
    const list = sheet(book, 'DropDown List',
      ['رده خودرو','نوع بدنه','قوای محرکه','گیربکس','سیستم محرک مجاز','حالت بار','وضعیت تأیید','وضعیت',
        ...(driveDays.length ? ['روز','نوع جاده روز'] : [])],
      [16,34,30,24,26,43,22,15,...(driveDays.length ? [12,24] : [])]);
    const numbers = sheet(book, 'Test Numbers', ['شاخص','تعداد زیرشاخص','تعداد آزمون'], [38,20,18]);
    const summary = sheet(book, 'Summary', ['ردیف','شاخص','زیرشاخص','تعداد آزمون'], [11,33,58,18]);
    const ids = new Map((window.BAMCO_WORKBOOK?.criteria || []).map((item, i) => [item.name, i + 1]));
    const groups = new Map();
    for (const test of tests) {
      const {cat, sub, vehicle = {}, scope = []} = test;
      if (!ids.has(cat)) ids.set(cat, ids.size + 1);
      if (!groups.has(cat)) groups.set(cat, {number:ids.get(cat), subs:new Map(), count:0});
      const group = groups.get(cat);
      const index = (group.subs.get(sub) || 0) + 1;
      group.subs.set(sub, index);
      group.count++;
      const roads = [...(test.routeIds || []), ...(test.stationary ? ['stationary'] : [])];
      const routes = roads.map(key => window.BAMCO_QUESTION_BANK?.routeNames?.[key]?.[0] || key);
      const row = append(criteria, [
        group.number, cat, sub, index, test.name, join(vehicle.cls), join(vehicle.body), join(vehicle.power),
        join(vehicle.gear), join(vehicle.drive), test.profile, join(test.loadConditions), test.measure,
        review[test.approved === true ? 0 : 1], activity[test.active === false ? 1 : 0],
        join(['comprehensive', ...scope].map(key => placements[key] || key)), join(routes) || test.route,
        (test.days || []).join('، '), test.freq, test.id, test.sourceId ?? null
      ]);
      colorRow(row, cat);
      row.getCell('N').font = {...row.getCell('N').font,bold:true,color:{argb:test.approved === true ? 'FF116246' : 'FF875A13'}};
    }
    criteria.autoFilter = 'A1:U' + criteria.rowCount;
    dropdowns(list, criteria, tests, driveDays);
    summaries(groups, numbers, summary, tests.length);
    finishTypography(book);
    return book;
  }

  async function download(tests, options = {}) {
    const book = build(await window.BAMCO_EXCEL.load(), tests, options);
    const blob = new Blob([await book.xlsx.writeBuffer()], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const link = document.createElement('a');
    link.download = ({en:'Vehicle_Evaluation', zh:'题库'}[options.language] || 'بانک سؤالات') + '.xlsx';
    link.href = URL.createObjectURL(blob);
    try {
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
  }

  window.BAMCO_QUESTION_EXPORT = {download, build};
})();
