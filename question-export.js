(() => {
  'use strict';
  const persianHeaders = [
    'شماره', 'شاخص', 'زیرشاخص', 'ردیف', 'آزمون', 'پروفایل یا شرایط آزمون', 'روش سنجش',
    'رده خودرو', 'نوع بدنه', 'قوای محرکه', 'گیربکس', 'سیستم محرک', 'حالت بار', 'نوع جاده',
    'محل نمایش', 'تناوب اجرا در دوام'
  ];
  const labels = {
    fa: {title:'بانک سؤالات ارزیابی عملکرد خودرو', criteria:'Criteria', numbers:'Test Numbers', summary:'Summary',
      row:'ردیف', subCount:'تعداد زیرشاخص', testCount:'تعداد آزمون', total:'جمع'},
    en: {title:'Vehicle Performance Assessment Question Bank', criteria:'Criteria', numbers:'Test Numbers', summary:'Summary',
      row:'Item', subCount:'Subcriteria', testCount:'Tests', total:'Total',
      number:'No.', test:'Test', frequency:'Durability test frequency'},
    zh: {title:'车辆性能评估题库', criteria:'评估指标', numbers:'测试数量', summary:'汇总',
      row:'序号', subCount:'子指标数量', testCount:'测试数量', total:'合计',
      number:'编号', test:'测试', frequency:'耐久性测试频次'}
  };
  function locale(language) {
    const bank = window.BAMCO_QUESTION_BANK;
    const index = ['fa','en','zh'].indexOf(language);
    const rtl = language === 'fa';
    const copy = labels[language];
    const text = value => rtl || !value ? value : window.BAMCO_I18N.text(value,language);
    const word = key => bank.words[key]?.[index] || text(key);
    const caption = value => rtl ? value : bank.captions[value]?.[index] || text(value);
    const route = key => bank.routeNames[key]?.[index] || text(key);
    const headers = rtl ? persianHeaders : [
      copy.number,word('category'),word('sub'),copy.row,copy.test,word('profile'),word('measure'),
      word('cls'),word('body'),word('power'),word('gear'),word('vehicleDrive'),word('loads'),
      word('roads'),word('placement'),copy.frequency
    ];
    return {language,rtl,copy,text,word,caption,route,headers};
  }
  const join = values => [...new Set(values || [])].join(' / ');
  const fill = argb => ({type:'pattern', pattern:'solid', fgColor:{argb}});
  const edge = (style, argb) => ({style, color:{argb}});
  const grid = edge('thin','FFD2DFE8');
  const formula = (formula, result) => ({formula, result});

  function sheet(book, name, titles, widths, rtl, xSplit = 0) {
    const ws = book.addWorksheet(name, {
      views:[{rightToLeft:rtl, showGridLines:false, state:'frozen', xSplit, ySplit:1, zoomScale:85}],
      pageSetup:{orientation:'landscape', fitToPage:true, fitToWidth:xSplit ? 3 : 1,
        fitToHeight:0, printTitlesRow:'1:1'}
    });
    ws.columns = widths.map(width => ({width}));
    append(ws, titles, {header:true});
    return ws;
  }

  function append(ws, values, {header, total, theme, startGroup, startSub, endGroup} = {}) {
    const row = ws.addRow(values);
    const {rightToLeft:rtl, xSplit} = ws.views[0];
    const detail = xSplit > 0;
    const summary = ws.name === labels.fa.summary || ws.name === labels.zh.summary;
    const ink = theme ? 'FF'+theme.ink : 'FF1F4E78';
    const outline = edge('medium',ink);
    const top = header || total || startGroup ? outline : startSub ? edge('thin',ink) : grid;
    const bottom = total || endGroup ? outline : grid;
    let lines = 1;
    values.forEach((v, index) => {
      const col = index + 1, cell = row.getCell(col);
      const value = typeof v === 'string' ? v : '';
      const latin = /[a-z]/i.test(value) && !/[\u0600-\u06ff]/.test(value);
      const width = ws.getColumn(col).width;
      const display = rtl ? value : value.replace(/\p{Script=Han}/gu,'xx');
      const lineCount = display.split('\n').reduce((n,s) => n + Math.max(1, Math.ceil(s.length / (width * .80))), 0);
      lines = Math.max(lines, lineCount);
      const label = !header && !total && col <= (detail ? 3 : summary ? 2 : 1);
      const bg = header ? 'FF1F4E78' : total ? 'FFD9E9F7' : label ? 'FF'+theme.tint : row.number % 2 ? 'FFF5F8FB' : 'FFFFFFFF';
      // ExcelJS copies the font to merged children before the final font pass.
      const family = rtl ? 'B Nazanin' : window.BAMCO_EXCEL_FONTS.name(value,'Times New Roman');
      cell.font = {name:family, size:header ? 14 : 13, bold:!!(header || total || label),
        color:{argb:header ? 'FFFFFFFF' : label ? ink : 'FF173A53'}};
      const longText = !header && !label && width >= 40;
      cell.alignment = {vertical:'middle', horizontal:longText && !rtl ? 'left' : longText && !latin ? 'right' : 'center',
        readingOrder:!rtl || latin ? 'ltr' : 'rtl', wrapText:true};
      cell.fill = fill(bg);
      cell.border = {top, bottom, right:col === 1 ? outline : grid, left:col === values.length ? outline : grid};
    });
    row.height = header && rtl ? 44 : Math.min(409, Math.max(header ? 44 : detail ? 46 : 30, lines * 22 + 8));
    return row;
  }

  // Group by both keys before merging so edits and additions at the end of the
  // bank stay with their siblings. Keep the original order within each group.
  function groupTests(tests) {
    const ids = new Map((window.BAMCO_WORKBOOK?.criteria || []).map((item, i) => [item.name, i + 1]));
    const groups = new Map();
    for (const test of tests) {
      const {cat, sub} = test;
      if (!ids.has(cat)) ids.set(cat, ids.size + 1);
      if (!groups.has(cat)) groups.set(cat, {number:ids.get(cat), subs:new Map()});
      const {subs} = groups.get(cat);
      if (!subs.has(sub)) subs.set(sub, []);
      subs.get(sub).push(test);
    }
    return groups;
  }

  function mergeLabel(ws, first, last, col) {
    if (last <= first) return;
    const cell = ws.getCell(first,col);
    const {top, left, right} = cell.border;
    const bottom = ws.getCell(last,col).border.bottom;
    ws.mergeCells(first,col,last,col);
    // Merged children share a style in ExcelJS. Give only the outer edges a rule.
    for (let r = first; r <= last; r++) {
      const part = ws.getCell(r,col);
      const border = {left,right};
      if (r === first) { border.top = top; border.bottom = bottom; }
      if (r === last) border.bottom = bottom;
      part.style = {...part.style,border};
    }
  }

  function questionRow(test, number, index, phaseCount, format) {
    const {cat, sub, vehicle = {}, scope = []} = test;
    const {language,text,word,caption,route} = format;
    const placement = window.BAMCO_ASSESSMENT_RULES?.bankScope?.(test)
      ?? (scope.includes('durability') && !scope.includes('drive') ? ['drive', ...scope] : scope);
    const roads = [...(test.routeIds || []), ...(test.stationary ? ['stationary'] : [])];
    const list = values => join((values || []).map(caption));
    return [
      number, text(cat), text(sub), index, text(test.name), text(test.profile), text(test.measure),
      list(vehicle.cls), list(vehicle.body), list(vehicle.power), list(vehicle.gear), list(vehicle.drive),
      list(test.loadConditions), join(roads.map(route)) || text(test.route) || '',
      test.alignmentOnly ? word('drive') + ' · ' + word('alignmentOnly') : join(['comprehensive', ...placement].map(word)),
      window.BAMCO_QUESTION_BANK.frequency(test, phaseCount, language)
    ];
  }

  function build(Excel, tests, {phaseCount,language = 'fa'} = {}) {
    if (!tests.length) throw new Error('Empty question bank selection');
    const format = locale(language);
    const {rtl,copy,text,headers} = format;
    const book = new Excel.Workbook();
    book.creator = 'BAMCO';
    book.title = copy.title;
    book.calcProperties.fullCalcOnLoad = true;
    const criteria = sheet(book, copy.criteria, headers,
      [10,28,40,9,62,78,78,15,34,29,25,26,32,32,36,phaseCount > 40 ? 78 : 56], rtl, 4);
    const numbers = sheet(book, copy.numbers, [headers[1],copy.subCount,copy.testCount], [43,22,20], rtl);
    const summary = sheet(book, copy.summary, [copy.row,headers[1],headers[2],copy.testCount], [11,35,58,18], rtl);
    for (const [cat, {number,subs}] of groupTests(tests)) {
      const theme = window.BAMCO_QUESTION_BANK.criterionTheme(cat);
      const first = criteria.rowCount + 1, firstSub = summary.rowCount + 1;
      let subIndex = 0;
      for (const [sub, items] of subs) {
        const start = criteria.rowCount + 1;
        const lastSub = ++subIndex === subs.size;
        items.forEach((test, i) => {
          append(criteria, questionRow(test,number,i+1,phaseCount,format), {
            theme, startGroup:start === first && i === 0, startSub:i === 0, endGroup:lastSub && i === items.length - 1
          });
        });
        const end = criteria.rowCount;
        mergeLabel(criteria,start,end,3);
        // Excel retains only the anchor of a merge. Count unmerged sequence
        // numbers in this exact subgroup instead of comparing merged labels.
        append(summary, [number,text(cat),text(sub),formula(`COUNT(${criteria.name}!D${start}:D${end})`,items.length)],
          {theme,startGroup:start === first,endGroup:lastSub});
      }
      const last = criteria.rowCount, lastSub = summary.rowCount;
      for (const col of [1,2]) {
        mergeLabel(criteria,first,last,col);
        mergeLabel(summary,firstSub,lastSub,col);
      }
      append(numbers, [text(cat),formula(`COUNT(${summary.name}!D${firstSub}:D${lastSub})`,subs.size),
        formula(`SUM(${summary.name}!D${firstSub}:D${lastSub})`,last-first+1)], {theme});
    }
    const end = summary.rowCount;
    append(numbers, [copy.total,formula(`SUM(B2:B${numbers.rowCount})`,end-1),
      formula(`SUM(C2:C${numbers.rowCount})`,tests.length)], {total:true});
    append(summary, [copy.total,null,null,formula(`SUM(D2:D${end})`,tests.length)], {total:true});
    summary.mergeCells(end+1,1,end+1,3);
    return window.BAMCO_EXCEL_FONTS.apply(book,language);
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
