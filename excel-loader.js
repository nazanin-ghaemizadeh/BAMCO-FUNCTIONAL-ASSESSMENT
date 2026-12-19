// Both workbooks use the same local build, fetched only when a user requests Excel.
(() => {
 'use strict';
 let pending;
 function load(){
  if(window.ExcelJS?.Workbook)return Promise.resolve(window.ExcelJS);
  if(!pending)pending=new Promise((resolve,reject)=>{
   const script=document.createElement('script'),path='./vendor/exceljs.min.js';
   script.src=window.BAMCO_RELEASE?.asset(path)||path;
   script.onload=()=>window.ExcelJS?.Workbook?resolve(window.ExcelJS):script.onerror();
   script.onerror=()=>{script.remove();reject(new Error('ExcelJS unavailable'))};
   document.head.append(script);
  }).catch(error=>{pending=null;throw error});
  return pending;
 }
 window.BAMCO_EXCEL={load};
})();
