import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { createWorker } from 'tesseract.js';
import { auth, db } from './firebase';

const dict={
 my:{title:'စာရင်းဇယား',name:'အမည်',date:'ရက်စွဲ',seq:'စဉ်',item:'အမျိုးအမည်',qty:'အရေအတွက်',rate:'နှုန်း',amount:'ကျသင့်ငွေ',note:'မှတ်ချက်',total:'စုစုပေါင်း ကျသင့်ငွေ',add:'တန်းထပ်ထည့်ရန်',save:'Cloud မှာသိမ်းမည်',saved:'သိမ်းထားသောစာရင်းများ',new:'စာရင်းအသစ်',scan:'Camera Scan',scanHelp:'စာရွက်ဓာတ်ပုံ / လက်ရေး OCR / Barcode',read:'ပုံမှစာဖတ်မည်',apply:'ဖတ်ထားသောစာသားထည့်မည်',raw:'ဖတ်ရရှိသောစာသား (စစ်ဆေးပြင်ဆင်ပါ)',login:'အကောင့်ဝင်ရန်',register:'အကောင့်အသစ်ဖွင့်ရန်',email:'အီးမေးလ်',password:'စကားဝှက်',logout:'အကောင့်ထွက်ရန်',lang:'English',empty:'စာရင်းမရှိသေးပါ',delete:'ဖျက်ရန်',loading:'ဖတ်ရှုနေသည်…',hint:'Scan ဖတ်ပြီးနောက် OCR ရလဒ်ကို စစ်ဆေးပြင်ဆင်ပြီးမှ ဇယားထဲထည့်ပါ။'},
 en:{title:'Ledger Sheet',name:'Name',date:'Date',seq:'No.',item:'Item name',qty:'Quantity',rate:'Rate',amount:'Amount due',note:'Note',total:'Grand total',add:'Add row',save:'Save to cloud',saved:'Saved ledgers',new:'New ledger',scan:'Camera scan',scanHelp:'Paper photo / handwriting OCR / barcode',read:'Read image',apply:'Insert recognized text',raw:'Recognized text (review and edit)',login:'Sign in',register:'Create account',email:'Email',password:'Password',logout:'Sign out',lang:'မြန်မာ',empty:'No saved ledgers',delete:'Delete',loading:'Recognizing…',hint:'Review and correct OCR output before inserting it into the sheet.'}
};
const blank=()=>({item:'',qty:'',rate:'',note:''});
export default function App(){
 const [lang,setLang]=useState('my'),t=dict[lang], [uid,setUid]=useState(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[register,setRegister]=useState(false),[authError,setAuthError]=useState('');
 const [owner,setOwner]=useState(''),[date,setDate]=useState(new Date().toISOString().slice(0,10));
 const [rows,setRows]=useState(Array.from({length:10},blank)),[ledgers,setLedgers]=useState([]),[active,setActive]=useState('edit');
 const [scanText,setScanText]=useState(''),[scanBusy,setScanBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>onAuthStateChanged(auth,u=>setUid(u?.uid||null)),[]);
 useEffect(()=>{if(!uid)return;const q=query(collection(db,'users',uid,'ledgers'),orderBy('updatedAt','desc'));return onSnapshot(q,s=>setLedgers(s.docs.map(d=>({id:d.id,...d.data()}))),e=>setMessage(e.message));},[uid]);
 const total=useMemo(()=>rows.reduce((sum,r)=>sum+(Number(r.qty)||0)*(Number(r.rate)||0),0),[rows]);
 const update=(i,k,v)=>setRows(old=>old.map((r,n)=>n===i?{...r,[k]:v}:r));
 async function authSubmit(e){e.preventDefault();setAuthError('');try{if(register)await createUserWithEmailAndPassword(auth,email,password);else await signInWithEmailAndPassword(auth,email,password);}catch(e){setAuthError(e.message);}}
 async function save(){if(!uid){return;}try{await addDoc(collection(db,'users',uid,'ledgers'),{owner,date,rows,total,updatedAt:serverTimestamp()});setMessage(lang==='my'?'Cloud မှာ သိမ်းပြီးပါပြီ။':'Saved to cloud.');}catch(e){setMessage(e.message);}}
 async function openLedger(l){setOwner(l.owner||'');setDate(l.date||date);setRows(l.rows?.length?l.rows.map(r=>({...r})):Array.from({length:10},blank));setActive('edit');}
 async function removeLedger(id){if(confirm('Delete this ledger?'))await deleteDoc(doc(db,'users',uid,'ledgers',id));}
 function addRows(){setRows(old=>[...old,...Array.from({length:10},blank)]);}
 async function readImage(file){
  if(!file)return;setScanBusy(true);setMessage('');
  try{
   let barcodeText='';
   if('BarcodeDetector' in window){try{const detector=new window.BarcodeDetector({formats:['qr_code','ean_13','ean_8','code_128','code_39','upc_a','upc_e','itf','data_matrix','pdf417']});const bitmap=await createImageBitmap(file);const codes=await detector.detect(bitmap);barcodeText=codes.map(c=>c.rawValue).join('\\n');}catch{}}
   const worker=await createWorker('mya+eng');const result=await worker.recognize(file);await worker.terminate();
   setScanText([barcodeText,result.data.text].filter(Boolean).join('\\n'));
   setMessage(lang==='my'?'ဖတ်ပြီးပါပြီ။ ရလဒ်ကို စစ်ဆေးပါ။':'Scan complete. Review the result.');
  }catch(e){setMessage('Scan error: '+e.message);}finally{setScanBusy(false);}
 }
 function insertScan(){const lines=scanText.split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean);const parsed=lines.map(line=>{const p=line.split(/[;,\\t|]+/).map(x=>x.trim());return {item:p[0]||line,qty:p[1]||'',rate:p[2]||'',note:p.slice(3).join(' ')};});setRows(old=>[...old.filter(r=>r.item||r.qty||r.rate||r.note),...parsed]);setScanText('');}
 if(!uid)return <main className="wrap"><header><div><h1>{t.title}</h1><p>Daily work · Cloud ledger</p></div><button onClick={()=>setLang(lang==='my'?'en':'my')}>{t.lang}</button></header><form className="panel" onSubmit={authSubmit}><h2>{register?t.register:t.login}</h2><label>{t.email}<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>{t.password}<input type="password" minLength="6" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{authError&&<p className="error">{authError}</p>}<button className="primary">{register?t.register:t.login}</button><button type="button" className="link" onClick={()=>setRegister(!register)}>{register?t.login:t.register}</button></form></main>;
 return <main className="wrap">
  <header><div><h1>{t.title}</h1><p>Daily work · Cloud sync</p></div><div className="headBtns"><button onClick={()=>setLang(lang==='my'?'en':'my')}>{t.lang}</button><button onClick={()=>signOut(auth)}>{t.logout}</button></div></header>
  <nav><button className={active==='edit'?'active':''} onClick={()=>setActive('edit')}>{t.new}</button><button className={active==='saved'?'active':''} onClick={()=>setActive('saved')}>{t.saved}</button></nav>
  {message&&<p className="message">{message}</p>}
  {active==='edit'?<>
   <section className="panel"><div className="grid two"><label>{t.name}<input value={owner} onChange={e=>setOwner(e.target.value)} placeholder={t.name}/></label><label>{t.date}<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div></section>
   <section className="panel scan"><h2>{t.scan}</h2><p>{t.scanHelp}</p><label className="fileBtn"> <input type="file" accept="image/*" capture="environment" onChange={e=>readImage(e.target.files?.[0])}/>{scanBusy?t.loading:t.read}</label><small>{t.hint}</small>{scanText&&<><textarea value={scanText} onChange={e=>setScanText(e.target.value)} aria-label={t.raw}/><button className="primary" onClick={insertScan}>{t.apply}</button></>}</section>
   <section className="panel"><div className="tableScroll"><table><thead><tr><th>{t.seq}</th><th>{t.item}</th><th>{t.qty}</th><th>{t.rate}</th><th>{t.amount}</th><th>{t.note}</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td>{i+1}</td><td><input value={r.item} onChange={e=>update(i,'item',e.target.value)}/></td><td><input type="number" inputMode="decimal" value={r.qty} onChange={e=>update(i,'qty',e.target.value)}/></td><td><input type="number" inputMode="decimal" value={r.rate} onChange={e=>update(i,'rate',e.target.value)}/></td><td className="amount">{((Number(r.qty)||0)*(Number(r.rate)||0)).toLocaleString()}</td><td><input value={r.note} onChange={e=>update(i,'note',e.target.value)}/></td></tr>)}</tbody></table></div><button className="secondary" onClick={addRows}>{t.add} (+10)</button><div className="grand"><b>{t.total}</b><strong>{total.toLocaleString()}</strong></div><button className="primary full" onClick={save}>{t.save}</button></section>
  </>:<section><h2>{t.saved}</h2>{ledgers.length===0?<p className="empty">{t.empty}</p>:ledgers.map(l=><article className="saved" key={l.id}><div><b>{l.owner||'—'}</b><small>{l.date} · {Number(l.total||0).toLocaleString()}</small></div><button onClick={()=>openLedger(l)}>Open</button><button className="danger" onClick={()=>removeLedger(l.id)}>{t.delete}</button></article>)}</section>}
  <footer>Firebase Firestore · Cloud account sync</footer>
 </main>;
}
