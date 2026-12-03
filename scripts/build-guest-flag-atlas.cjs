'use strict';

// Pack the existing MIT-licensed country SVGs into one 2× image for offline use.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {chromium}=require('playwright');

const root=path.resolve(__dirname,'..'),flags=path.join(root,'assets','flags');
const window={};
vm.runInNewContext(fs.readFileSync(path.join(root,'dolphin-country-data.js'),'utf8'),{window});
const codes=Object.keys(window.DolphinCountryData.names).sort();
const images=codes.map(code=>{
 assert.match(code,/^[a-z]{2}$/);
 return 'data:image/svg+xml;base64,'+fs.readFileSync(path.join(flags,code+'.svg')).toString('base64');
});
const cells={columns:16,width:36,height:28};

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  const png=await page.evaluate(async({images,cells})=>{
   const canvas=document.createElement('canvas');
   canvas.width=cells.columns*cells.width;
   canvas.height=Math.ceil(images.length/cells.columns)*cells.height;
   const context=canvas.getContext('2d');
   for(const [index,source] of images.entries()){
    const img=new Image();
    img.src=source;
    await img.decode();
    const scale=Math.min(cells.width/img.naturalWidth,cells.height/img.naturalHeight);
    const width=img.naturalWidth*scale,height=img.naturalHeight*scale;
    const x=index%cells.columns*cells.width,y=Math.floor(index/cells.columns)*cells.height;
    context.drawImage(img,x+(cells.width-width)/2,y+(cells.height-height)/2,width,height);
   }
   return canvas.toDataURL('image/png').split(',')[1];
  },{images,cells});
  fs.writeFileSync(path.join(flags,'atlas-v1.png'),Buffer.from(png,'base64'));
  console.log('Packed '+images.length+' country and territory flags.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
