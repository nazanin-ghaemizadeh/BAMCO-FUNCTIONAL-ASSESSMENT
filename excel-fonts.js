// One type policy for ExcelJS workbooks and the lightweight OOXML writers.
(function(root) {
 'use strict';
 const fa='B Nazanin', en='Times New Roman', zh='Ma Shan Zheng';
 const faces=Object.freeze({fa,en,zh});
 // Keep numeric cells and formulas numeric. Only Persian sheets use the Persian number face.
 const numeric=language=>language==='fa'?fa:en;
 const plainHeh=root.BAMCO_PLAIN_HEH||(typeof module==='object'&&module.exports?require('./persian-text.js'):value=>root.BAMCO_I18N?.plainHeh?.(value)??value);
 const arabic=/[\p{Script=Arabic}\u0660-\u0669\u06f0-\u06f9]/u;
 const latin=/[\p{Script=Latin}0-9]/u;
 // Full-width brackets and CJK punctuation must follow the Chinese face even beside ASCII.
 const han=/[\p{Script=Han}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]/u;
 function face(ch) {
  return arabic.test(ch)?fa:latin.test(ch)?en:han.test(ch)?zh:null;
 }
 function name(value,fallback=fa) {
  if(typeof value!=='string')return fallback;
  return arabic.test(value)?fa:han.test(value)?zh:latin.test(value)?en:fallback;
 }
 function segments(text,fallback=fa) {
  text=plainHeh(text);
  const runs=[];
  let start=0,offset=0,current=null;
  for(const ch of text){
   const next=face(ch);
   if(next&&current&&next!==current){
    runs.push({text:text.slice(start,offset),name:current});
    start=offset;
   }
   if(next)current=next;
   offset+=ch.length;
  }
  runs.push({text:text.slice(start),name:current||fallback});
  return runs;
 }
 function font(base,family) {
  const result={...base,name:family};
  // A workbook theme may otherwise take precedence over the requested family.
  delete result.scheme;
  return result;
 }
 function styled(parts,base,fallback) {
  return parts.flatMap(part=>segments(part.text,fallback).map(run=>({
   text:run.text,font:font({...base,...part.font},run.name)
  })));
 }
 function apply(book,language='fa') {
  const fallback=faces[language]||fa;
  book.eachSheet(sheet=>sheet.eachRow(row=>row.eachCell({includeEmpty:true},cell=>{
   // Merged children delegate their value to the master. Never write it twice.
   if(cell.isMerged&&cell.master!==cell)return;
   const value=cell.value;
   if(value==null&&!cell.font&&!cell.note)return;
   const plain=typeof value==='string';
   const text=plain?value:value?.richText?.map(run=>run.text).join('')??value?.text;
   const isNumber=typeof value==='number'||value?.formula!=null||value?.sharedFormula!=null;
   const base=font(cell.font,isNumber?name(value?.result,numeric(language)):name(text,fallback));
   cell.style={...cell.style,font:base};
   if(plain){
    const runs=segments(text,fallback);
    if(runs.length>1)cell.value={richText:runs.map(run=>({text:run.text,font:font(base,run.name)}))};
    else if(runs[0].text!==text)cell.value=runs[0].text;
   }else if(value?.richText){
    cell.value={...value,richText:styled(value.richText,base,fallback)};
   }
   const note=cell.note;
   if(typeof note==='string'&&note)cell.note={texts:styled([{text:note}],{},fallback)};
   else if(note?.texts)cell.note={...note,texts:styled(note.texts,{},fallback)};
  })));
  return book;
 }
 const api={faces,numeric,name,segments,apply};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BAMCO_EXCEL_FONTS=api;
})(typeof window==='object'?window:globalThis);
