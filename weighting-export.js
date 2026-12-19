// Local-only export for the questionnaire manager. No service credentials or links are serialized.
(() => {
'use strict';
const encoder = new TextEncoder();
const xml = value => String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
  .replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const mainNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageNS='http://schemas.openxmlformats.org/package/2006/relationships';
const xlsxType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// ZIP32 with UTF-8 filenames. Compress the worksheet XML once, store the finished workbooks as-is.
const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let k=0;k<8;k++)value=(value>>>1)^((value&1)?0xedb88320:0);
  return value>>>0;
});
function checksum(bytes){
  let value=0xffffffff;
  for(const byte of bytes)value=(value>>>8)^crcTable[(value^byte)&255];
  return (value^0xffffffff)>>>0;
}
async function entry(filename,bytes,compress=false){
  let data=bytes,method=0;
  if(compress&&typeof CompressionStream!=='undefined'){
    let stream;
    try{stream=new CompressionStream('deflate-raw')}catch{/* Older browsers support stored ZIP entries. */}
    if(stream){
      const body=new Blob([bytes]).stream().pipeThrough(stream);
      const packed=new Uint8Array(await new Response(body).arrayBuffer());
      if(packed.length<bytes.length){data=packed;method=8}
    }
  }
  return {name:encoder.encode(filename),data,method,crc:checksum(bytes),size:bytes.length};
}
function zip(entries,type){
  const files=[],directory=[],now=new Date();
  const date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
  const time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1;
  let offset=0,dirSize=0;
  for(const {name,data,method,crc,size} of entries){
    const local=new DataView(new ArrayBuffer(30)),central=new DataView(new ArrayBuffer(46));
    local.setUint32(0,0x04034b50,true);
    local.setUint16(4,20,true);
    local.setUint16(6,0x0800,true);
    local.setUint16(8,method,true);
    local.setUint16(10,time,true);
    local.setUint16(12,date,true);
    local.setUint32(14,crc,true);
    local.setUint32(18,data.length,true);
    local.setUint32(22,size,true);
    local.setUint16(26,name.length,true);
    central.setUint32(0,0x02014b50,true);
    central.setUint16(4,20,true);
    new Uint8Array(central.buffer,6,26).set(new Uint8Array(local.buffer,4,26));
    central.setUint32(42,offset,true);
    files.push(local.buffer,name,data);directory.push(central.buffer,name);
    offset+=local.byteLength+name.length+data.length;
    dirSize+=central.byteLength+name.length;
  }
  if(!entries.length||entries.length>=65535||offset+dirSize>=0xffffffff)throw Error('Invalid archive size');
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,entries.length,true);
  end.setUint16(10,entries.length,true);
  end.setUint32(12,dirSize,true);
  end.setUint32(16,offset,true);
  return new Blob([...files,...directory,end.buffer],{type});
}
function uniqueName(base,used){
  let name=base,serial=1;
  while(used.has(name.toLowerCase()))name=base+' ('+(++serial)+')';
  used.add(name.toLowerCase());
  return name;
}
function workbookName(value,used){
  let base=String(value).normalize('NFC').replace(/[\x00-\x1f\x7f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]+/g,' ')
    .replace(/\s+/g,' ').replace(/^[. ]+|[. ]+$/g,'');
  base=Array.from(base).slice(0,60).join('').replace(/[. ]+$/,'')||'BAMCO';
  if(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base))base='_'+base;
  return uniqueName(base,used)+'.xlsx';
}

// Use a cell font for single-script values. Mixed labels need explicit rich text runs,
// including the original color and weight so headers stay legible on dark fills.
const faces={fa:'B Nazanin',en:'Times New Roman',zh:'Microsoft YaHei'};
const colors=['27473F','FFFFFF','145944','5A427C'];
// Font variant, fill, and optional alignment to the leading edge of the sheet.
const cellFormats=[
  [0,0,true],[1,2],[0,3,true],[2,4],[3,5],[0,0],[0,3],[2,3,true],
  [1,6],[1,7],[1,8],[2,0],[3,0]
];
function fontProperties(script,variant,run=false){
  return '<'+(run?'rFont':'name')+' val="'+faces[script]+'"/>'+(variant?'<b/>':'')+
    '<color rgb="FF'+colors[variant]+'"/><sz val="'+(script==='fa'?13:11)+'"/>';
}
function textRuns(value,fallback){
  const runs=[];
  let script,start=0;
  // Leave punctuation and spaces intact. Keep Latin acronyms such as (BO) and 4WD together.
  for(const match of value.matchAll(/(\p{Script=Arabic}+)|(\p{Script=Han}+)|[(（]?[0-9]*\p{Script=Latin}+/gu)){
    const next=match[1]?'fa':match[2]?'zh':'en';
    if(script&&script!==next){
      runs.push({script,text:value.slice(start,match.index)});
      start=match.index;
    }
    script=next;
  }
  runs.push({script:script||fallback,text:value.slice(start)});
  return runs;
}
function inlineText(runs,style){
  const element=text=>'<t xml:space="preserve">'+xml(text)+'</t>';
  if(runs.length===1)return element(runs[0].text);
  const variant=cellFormats[style][0];
  return runs.map(({script,text})=>'<r><rPr>'+fontProperties(script,variant,true)+'</rPr>'+element(text)+'</r>').join('');
}
function styles(scripts){
  const fonts=scripts.flatMap(script=>colors.map((_,variant)=>'<font>'+fontProperties(script,variant)+'</font>'));
  const fills=['215D50','F1F7F5','E2F3EA','F1ECF8','35576C','347961','6C558C'].map(color=>
    '<fill><patternFill patternType="solid"><fgColor rgb="FF'+color+'"/><bgColor indexed="64"/></patternFill></fill>');
  const xf=(font,fill,align)=>'<xf numFmtId="0" fontId="'+font+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">'+
    '<alignment horizontal="'+align+'" vertical="center" wrapText="1"/></xf>';
  const start=scripts[0]==='fa'?'right':'left';
  const formats=scripts.flatMap((_,i)=>cellFormats.map(([font,fill,leading])=>
    xf(i*colors.length+font,fill,leading?start:'center')));
  // Keep the Normal style at zero. Some readers treat this index as unformatted.
  formats.unshift('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>');
  return '<styleSheet xmlns="'+mainNS+'"><fonts count="'+fonts.length+'">'+fonts.join('')+'</fonts>'+
    '<fills count="'+(fills.length+2)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+fills.join('')+'</fills>'+
    '<borders count="1"><border><left/><right/><top/><bottom style="hair"><color rgb="FFD7E7DF"/></bottom></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="'+formats.length+'">'+formats.join('')+'</cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
// Two response columns per expert take the matrix beyond column Z with only twelve experts.
function columnName(index){
  let result='';
  for(let n=index+1;n;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;
  return result;
}
function worksheet({rows,widths,profile,headers=1,freeze=0,merges=[],styleFor},scripts){
  const language=scripts[0];
  if(widths.length>16384)throw Error('Excel column limit exceeded');
  const letters=widths.map((_,i)=>columnName(i));
  const ref=(c,r)=>letters[c]+(r+1);
  const last=ref(widths.length-1,rows.length-1);
  const pane='<pane '+(freeze?'xSplit="'+freeze+'" ':'')+'ySplit="'+headers+'" topLeftCell="'+ref(freeze,headers)+'" activePane="'+(freeze?'bottomRight':'bottomLeft')+'" state="frozen"/>';
  const merged=merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(([a,b])=>'<mergeCell ref="'+ref(a,0)+':'+ref(b,0)+'"/>').join('')+'</mergeCells>':'';
  const headingWidths=widths.slice();
  for(const [a,b] of merges)headingWidths[a]=widths.slice(a,b+1).reduce((sum,w)=>sum+w,0);
  const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('');
  const content=rows.map((row,r)=>{
    const cells=row.map((value,c)=>{
      const style=styleFor?styleFor(r,c):r===0?1:profile?(c?0:7):c===5?3:c===6?4:c===0||c===7?(r%2?5:6):(r%2?0:2);
      const runs=value==null||value===''||typeof value==='number'?null:textRuns(String(value),language);
      const styleId=1+style+(runs?scripts.indexOf(runs[0].script)*cellFormats.length:0);
      const start='<c r="'+ref(c,r)+'" s="'+styleId+'"';
      if(value==null||value==='')return start+'/>';
      if(typeof value==='number')return start+'><v>'+value+'</v></c>';
      // Always write user-entered values as literal strings, including strings beginning with "=".
      return start+' t="inlineStr"><is>'+inlineText(runs,style)+'</is></c>';
    });
    const ratio=language==='zh'?2:1.13;
    const sizes=r===0?headingWidths:widths;
    const lines=Math.max(...row.map((value,c)=>String(value??'').split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length*ratio/sizes[c])),0)));
    const height=Math.min(400,Math.max(r<headers?52:profile?34:42,lines*20+10));
    return '<row r="'+(r+1)+'" ht="'+height+'" customHeight="1">'+cells.join('')+'</row>';
  });
  return '<worksheet xmlns="'+mainNS+'"><dimension ref="A1:'+last+'"/><sheetViews><sheetView workbookViewId="0" rightToLeft="'+(language==='fa'?1:0)+'">'+
    pane+'</sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="28"/><cols>'+columns+'</cols><sheetData>'+content.join('')+'</sheetData>'+
    (profile?'':'<autoFilter ref="A'+headers+':'+last+'"/>')+merged+'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'+
    '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
async function workbook(sheets,language){
  const files=[],add=(name,text)=>files.push(entry(name,encoder.encode(text),true));
  const part=(name,type)=>'<Override PartName="/xl/'+name+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>';
  const relation=(id,type,target)=>'<Relationship Id="rId'+id+'" Type="'+relNS+'/'+type+'" Target="'+target+'"/>';
  add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    part('workbook.xml','sheet.main')+part('styles.xml','styles')+sheets.map((_,i)=>part('worksheets/sheet'+(i+1)+'.xml','worksheet')).join('')+'</Types>');
  add('_rels/.rels','<Relationships xmlns="'+packageNS+'">'+relation(1,'officeDocument','xl/workbook.xml')+'</Relationships>');
  add('xl/workbook.xml','<workbook xmlns="'+mainNS+'" xmlns:r="'+relNS+'"><sheets>'+
    sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
  add('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+packageNS+'">'+
    sheets.map((_,i)=>relation(i+1,'worksheet','worksheets/sheet'+(i+1)+'.xml')).join('')+relation('Styles','styles','styles.xml')+'</Relationships>');
  const scripts=[language,...Object.keys(faces).filter(script=>script!==language)];
  add('xl/styles.xml',styles(scripts));
  sheets.forEach((s,i)=>add('xl/worksheets/sheet'+(i+1)+'.xml',worksheet(s,scripts)));
  return zip(await Promise.all(files),xlsxType);
}

function create({language,groups}){
  const files=[],used=new Set();
  const li=['fa','en','zh'].indexOf(language),text=(...labels)=>labels[li];
  const copy=window.BAMCO_WEIGHTING_COPY;
  const labels={
    comparison:text('مقایسه پاسخ خبرگان','Expert response comparison','专家答卷对比'),
    selections:text('انتخاب‌های خبرگان','Expert selections','专家选择'),
    profile:text('مشخصات ارزیاب','Evaluator details','评估员资料'),
    main:groups[0].title,sub:text('زیرشاخص‌ها','Subcriteria','子指标'),
    group:text('گروه شاخص','Criterion group','指标组'),number:text('ردیف','No.','序号'),
    best:text('مهم‌ترین گزینه','Most important','最重要项'),worst:text('کم‌اهمیت‌ترین گزینه','Least important','最不重要项'),
    status:text('وضعیت بخش','Section status','填写状态'),
    done:text('تکمیل‌شده','Complete','已完成'),draft:text('در حال تکمیل','In progress','填写中'),fresh:text('شروع نشده','Not started','未开始')
  };
  const lookup=(key,index)=>index==null||index===''?'':copy[key][index]?.[li]??String(index);
  function details(profile,states){
    const areas=(profile.specialty||[]).map(i=>String(i)==='4'&&profile.other
      ?lookup('fields',i)+' ('+profile.other+')':lookup('fields',i));
    const completed=states.filter(status=>status==='done').length;
    return {name:labels.profile,profile:true,widths:[43,76],rows:[
      [labels.profile,text('پاسخ','Response','答卷内容')],
      ...['name','org','position'].map(k=>[copy[k][li],profile[k]]),
      [copy.experience[li],lookup('years',profile.experience)],
      [copy.specialty[li],areas.join(['، ',', ','、'][li])],
      [copy.familiarity[li],lookup('levels',profile.familiarity)],
      [text('وضعیت پرسش‌نامه','Questionnaire status','问卷状态'),completed===groups.length?labels.done:states.every(s=>s==='fresh')?labels.fresh:labels.draft],
      [text('بخش‌های تکمیل‌شده','Completed sections','已完成部分'),completed+' / '+groups.length],
      [text('راهنمای مقایسه‌ها','Comparison scale','比较说明'),text(
        'اعداد ۱ تا ۹ میزان برتری را نشان می‌دهند. عدد ۱ به معنای اهمیت برابر است. خانه خالی یعنی پاسخی ثبت نشده است.',
        'Values range from 1 to 9. A value of 1 means equal importance. Blank cells have no saved answer.',
        '比较值为 1 至 9。1 表示同等重要，空白表示未填写。')],
      ['BO',text('برتری مهم‌ترین گزینه نسبت به گزینه این ردیف','Importance of the most important item relative to this row’s item','最重要项相对于本行项目的重要程度')],
      ['OW',text('برتری گزینه این ردیف نسبت به کم‌اهمیت‌ترین گزینه','Importance of this row’s item relative to the least important item','本行项目相对于最不重要项的重要程度')]
    ]};
  }
  function answers(main,forms,states){
    const rows=[[
      labels.number,labels.group,
      main?text('شاخص اصلی','Criterion','主指标'):text('زیرشاخص','Subcriterion','子指标'),
      labels.best,labels.worst,
      text('برتری مهم‌ترین گزینه نسبت به این مورد (BO)','Best to this item (BO)','最重要项相对本项 (BO)'),
      text('برتری این مورد نسبت به کم‌اهمیت‌ترین گزینه (OW)','This item to worst (OW)','本项相对最不重要项 (OW)'),
      labels.status
    ]];
    groups.forEach(({title,names},g)=>{
      if((g===0)!==main)return;
      const f=forms[g];
      names.forEach((name,i)=>rows.push([i+1,title,name,names[f?.best],names[f?.worst],f?.bo[i],f?.ow[i],labels[states[g]]]));
    });
    return {name:main?labels.main:labels.sub,widths:[10,28,40,34,34,23,24,21],rows};
  }
  // Use the very same rows as the individual files, without another fetch or a name-based join.
  const comparisonName=workbookName(labels.comparison,used);
  const headings=new Set();
  function matrix(source){
    const title=labels.comparison+' · '+source.name+'\n'+text(
      'مبنای مقایسه هر نفر در برگه «'+labels.selections+'» آمده است.',
      'See “'+labels.selections+'” for each expert’s reference items.',
      '各位专家的比较基准见“'+labels.selections+'”工作表。');
    return {
      name:source.name,headers:2,freeze:3,merges:[[0,2]],widths:[10,26,40],
      rows:[[title,null,null],...source.rows.map(row=>row.slice(0,3))],
      styleFor(r,c){
        if(r===0)return c<3||Math.floor((c-3)/2)%2===0?1:8;
        if(r===1)return c<3?1:c%2?9:10;
        if(c<3)return c===0?(r%2?6:5):(r%2?2:0);
        return c%2?(r%2?11:3):(r%2?12:4);
      }
    };
  }
  function appendPair(sheet,source,heading){
    const column=sheet.widths.length;
    sheet.widths.push(20,20);
    sheet.merges.push([column,column+1]);
    sheet.rows[0].push(heading,null);
    source.rows.forEach((row,i)=>sheet.rows[i+1].push(row[5],row[6]));
  }
  // BO and OW may use different reference items for each expert, even for the same group.
  const selections={
    name:labels.selections,freeze:3,widths:[10,30,26],
    rows:[[labels.number,labels.group,text('نوع پاسخ','Response','答卷内容')]],
    styleFor(r,c){
      if(r===0)return c<3||c%2?1:8;
      if(c<2)return c===0?6:7;
      return (r-1)%3===0?3:(r-1)%3===1?4:5;
    }
  };
  groups.forEach(({title},i)=>{
    for(const field of [labels.best,labels.worst,labels.status])selections.rows.push([i+1,title,field]);
  });
  let mainMatrix,subMatrix;
  return {
    async add(profile,forms,states){
      const main=answers(true,forms,states),sub=answers(false,forms,states);
      const book=await workbook([details(profile,states),main,sub],language);
      files.push(await entry(workbookName(profile.name,used),new Uint8Array(await book.arrayBuffer())));
      const heading=uniqueName(profile.name.normalize('NFC').trim(),headings);
      mainMatrix??=matrix(main);
      subMatrix??=matrix(sub);
      appendPair(mainMatrix,main,heading);
      appendPair(subMatrix,sub,heading);
      selections.widths.push(36);
      selections.rows[0].push(heading);
      groups.forEach(({names},g)=>{
        const form=forms[g],first=1+3*g;
        selections.rows[first].push(names[form?.best]);
        selections.rows[first+1].push(names[form?.worst]);
        selections.rows[first+2].push(labels[states[g]]);
      });
    },
    async finish(){
      if(!files.length)throw Error('No responses');
      const combined=await workbook([mainMatrix,subMatrix,selections],language);
      const first=await entry(comparisonName,new Uint8Array(await combined.arrayBuffer()));
      return zip([first,...files],'application/zip');
    }
  };
}
window.BAMCO_WEIGHTING_EXPORT={create};
})();
