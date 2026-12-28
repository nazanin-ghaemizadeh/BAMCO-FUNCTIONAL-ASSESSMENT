(function(){
'use strict';
async function png(svg,font,language){
 const source=new DOMParser().parseFromString(svg,'image/svg+xml'),root=source.documentElement;
 if(source.querySelector('parsererror'))throw Error('Invalid chart');
 if(language==='en'||language==='zh'){
  const latin=value=>window.BAMCO_LATIN_DIGITS?.(value)??value.replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16).replace(/٫/g,'.').replace(/٬/g,',').replace(/٪/g,'%');
  for(const el of root.querySelectorAll('text,tspan,title,desc')){
   for(const node of el.childNodes)if(node.nodeType===3)node.data=latin(node.data);
  }
  if(!/^[\s'"]*Times New Roman/i.test(font))font='"Times New Roman","Assessment Latin",'+font;
 }
 const box=root.getAttribute('viewBox').split(/\s+/).map(Number),width=box[2],height=box[3];
 root.setAttribute('width',width);root.setAttribute('height',height);root.style.fontFamily=font;
 await window.BAMCO_TYPE?.embedChart?.(root,font,language);
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(source)],{type:'image/svg+xml;charset=utf-8'}));
 try{const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url}),canvas=document.createElement('canvas'),scale=Math.min(2,6000/width);canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return {data:canvas.toDataURL('image/png'),width,height}}finally{URL.revokeObjectURL(url)}
}
async function build(Excel,sheets,charts,options={}){
 const language=options.language||(options.rtl?'fa':window.BAMCO_I18N?.language==='zh'?'zh':'en');
 const rtl=options.rtl??(language==='fa');
 const font=options.font||window.BAMCO_TYPE?.family?.(language)||'"B Nazanin","Assessment Latin","Times New Roman","Ma Shan Zheng",serif';
 const book=new Excel.Workbook();book.creator='BAMCO';book.created=new Date();
 for(const data of sheets){const sheet=book.addWorksheet(data.name,{views:[{rightToLeft:rtl,state:'frozen',ySplit:1}]});sheet.columns=(data.widths||data.rows[0].map(()=>24)).map(width=>({width}));sheet.addRows(data.rows);sheet.eachRow((row,index)=>{row.height=index===1?34:42;row.eachCell(cell=>{cell.font={name:data.font||'Times New Roman',size:12,color:{argb:index===1?'FFFFFFFF':'FF173E62'}};cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:index===1?'FF204E70':index%2?'FFF4F8FB':'FFFFFFFF'}};cell.border={bottom:{style:'thin',color:{argb:'FFDCE7EE'}}}})});for(const col of data.percentCols||[])sheet.getColumn(col+1).numFmt='0.0%';
  for(const col of data.distanceCols||[])sheet.getColumn(col+1).eachCell(cell=>{
   if(typeof cell.value==='number')cell.numFmt=Number.isInteger(cell.value)?'#,##0':'#,##0.0##';
  });
  sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:data.rows[0].length}}}
 const sheet=book.addWorksheet('Charts',{views:[{rightToLeft:rtl}]});sheet.columns=Array.from({length:18},()=>({width:12}));let row=1;
 await document.fonts?.ready;
 for(const chart of charts){const bitmap=await png(chart.svg,font,language),width=Math.min(1400,bitmap.width),height=width/bitmap.width*bitmap.height;sheet.mergeCells(row,1,row,18);sheet.getCell(row,1).value=chart.name;sheet.getCell(row,1).font={name:'Times New Roman',size:16,bold:true,color:{argb:'FF173E62'}};sheet.getCell(row,1).alignment={horizontal:'center'};sheet.getRow(row).height=32;const image=book.addImage({base64:bitmap.data,extension:'png'});sheet.addImage(image,{tl:{col:0,row},ext:{width,height},editAs:'oneCell'});row+=Math.ceil(height/20)+4;}
 window.BAMCO_EXCEL_FONTS.apply(book,language);
 return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
window.BAMCO_REPORT_EXPORT={build};
})();
