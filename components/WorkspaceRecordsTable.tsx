"use client";
import {useEffect,useMemo,useState} from "react";
import {ArrowDown,ArrowUp,ArrowUpDown,ChevronLeft,ChevronRight,Columns3,Filter,RotateCcw,Search,X} from "lucide-react";

export type Column<T>={key:string,label:string,get:(row:T)=>string|number|null|undefined,required?:boolean,render?:(row:T)=>React.ReactNode,width?:number};
type Props<T extends {id:string}>={
 moduleKey:string;rows:T[];columns:Column<T>[];onOpen:(item:T)=>void;
 initialSort?:string;emptyLabel?:string;statusKey?:string;title?:string;filterKeys?:string[];
};
const PAGE_SIZES=[25,50,75,100];
export default function WorkspaceRecordsTable<T extends {id:string}>({
 moduleKey,rows,columns,onOpen,initialSort="name",emptyLabel="No records match your search.",statusKey,title,filterKeys
}:Props<T>){
 const preferenceKey="tcc:record-grid:"+moduleKey;
 const [query,setQuery]=useState(""),[showFilters,setShowFilters]=useState(false),[status,setStatus]=useState("all");
 const [extraFilters,setExtraFilters]=useState<Record<string,string>>({});
 const effectiveFilters=filterKeys?.length?filterKeys:(statusKey?[statusKey]:[]);
 const [sort,setSort]=useState(initialSort),[descending,setDescending]=useState(initialSort==="updated_at"||initialSort==="created_at");
 const [page,setPage]=useState(1),[pageSize,setPageSize]=useState(25),[columnsOpen,setColumnsOpen]=useState(false);
 const [visible,setVisible]=useState<string[]>(()=>columns.map(c=>c.key)),[ready,setReady]=useState(false);
 useEffect(()=>{
  try{const raw=window.localStorage.getItem(preferenceKey);if(raw){
   const p=JSON.parse(raw) as {visible?:string[],size?:number,sort?:string,desc?:boolean};
   if(p.visible){const known=columns.filter(c=>c.required||p.visible?.includes(c.key)).map(c=>c.key);if(known.length)setVisible(known)}
   if(PAGE_SIZES.includes(Number(p.size)))setPageSize(Number(p.size));
   if(p.sort&&columns.some(c=>c.key===p.sort))setSort(p.sort);
   if(typeof p.desc==="boolean")setDescending(p.desc);
  }}catch{}setReady(true);
  try{const raw=window.sessionStorage.getItem(preferenceKey+":query");if(raw){const v=JSON.parse(raw);if(typeof v.query==="string")setQuery(v.query);if(v.filters&&typeof v.filters==="object")setExtraFilters(v.filters);if(typeof v.showFilters==="boolean")setShowFilters(v.showFilters)}}catch{}
 },[moduleKey]);
 useEffect(()=>{if(!ready)return;try{window.localStorage.setItem(preferenceKey,JSON.stringify({visible,size:pageSize,sort,desc:descending}))}catch{}},[visible,pageSize,sort,descending,ready,moduleKey]);
 useEffect(()=>{if(!ready)return;try{window.sessionStorage.setItem(preferenceKey+":query",JSON.stringify({query,filters:extraFilters,showFilters}))}catch{}},[query,extraFilters,showFilters,ready,moduleKey]);
 useEffect(()=>setPage(1),[query,status,extraFilters,pageSize,sort,descending]);
 const filterOptions=useMemo(()=>Object.fromEntries(effectiveFilters.map(key=>[key,[...new Set(rows.map(r=>String(columns.find(c=>c.key===key)?.get(r)??"")).filter(Boolean))].sort()])),[rows,columns,effectiveFilters.join("|")]);
 const filtered=useMemo(()=>{
  const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(r=>{
   if(statusKey&&status!=="all"&&String(columns.find(c=>c.key===statusKey)?.get(r)??"")!==status)return false;
   if(!Object.entries(extraFilters).every(([key,value])=>value==="all"||String(columns.find(c=>c.key===key)?.get(r)??"")===value))return false;
   return terms.every(term=>columns.some(c=>String(c.get(r)??"").toLocaleLowerCase().includes(term)));
  }).sort((a,b)=>{
   const column=columns.find(c=>c.key===sort);
   const aa=column?.get(a),bb=column?.get(b);
   const compare=String(aa??"").localeCompare(String(bb??""),undefined,{numeric:true,sensitivity:"base"});
   const diff=descending?-compare:compare;
   return diff||a.id.localeCompare(b.id);
  });
 },[rows,query,status,extraFilters,sort,descending,columns,statusKey]);
 const count=filtered.length,totalPages=Math.max(1,Math.ceil(count/pageSize)),safePage=Math.min(page,totalPages);
 const start=(safePage-1)*pageSize,shown=filtered.slice(start,start+pageSize);
 const chosen=columns.filter(c=>c.required||visible.includes(c.key));
 const clear=()=>{setQuery("");setStatus("all");setExtraFilters({});setPage(1)};
 const cycleSort=(key:string)=>{if(sort===key)setDescending(v=>!v);else{setSort(key);setDescending(false)}};
 return <div className="tcc-record-workspace">
  <div className="tcc-grid-toolbar">
   <div className="tcc-grid-search"><Search size={16}/><input aria-label={"Search "+(title||moduleKey)} placeholder="Search records..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button className="icon-btn" aria-label="Clear search" onClick={()=>setQuery("")}><X size={15}/></button>}</div>
   <button className={"btn secondary "+(showFilters?"tcc-active-filter":"")} onClick={()=>setShowFilters(v=>!v)} aria-expanded={showFilters}><Filter size={15}/> Filters{Object.values(extraFilters).filter(v=>v!=="all").length?" • "+Object.values(extraFilters).filter(v=>v!=="all").length:""}</button>
   <div className="tcc-column-container">
    <button className={"btn secondary "+(columnsOpen?"tcc-active-filter":"")} onClick={()=>setColumnsOpen(v=>!v)} aria-expanded={columnsOpen}><Columns3 size={15}/> Columns</button>
    {columnsOpen&&<div className="tcc-column-popover"><strong>Customize Columns</strong><small>Choose visible columns. Your preference is saved for this module.</small><div className="tcc-column-options">{columns.map(c=><label key={c.key}><input type="checkbox" checked={c.required||visible.includes(c.key)} disabled={c.required} onChange={e=>setVisible(v=>e.target.checked?[...v,c.key]:v.filter(k=>k!==c.key))}/>{c.label}{c.required&&<span>Required</span>}</label>)}</div><div className="tcc-column-footer"><button className="btn secondary small" onClick={()=>setVisible(columns.map(c=>c.key))}>Default View</button><button className="btn primary small" onClick={()=>setColumnsOpen(false)}>Apply</button></div></div>}
   </div>
   <button title="Reset filters" className="icon-btn" onClick={clear}><RotateCcw size={16}/></button>
  </div>
  {showFilters&&<div className="tcc-filter-panel"><div><strong>Quick filters</strong><span>Conditions apply together (AND)</span></div>{effectiveFilters.map(key=>{const c=columns.find(x=>x.key===key);return <label key={key}>{c?.label||key}<select aria-label={"Filter by "+(c?.label||key)} value={extraFilters[key]||"all"} onChange={e=>setExtraFilters(v=>({...v,[key]:e.target.value}))}><option value="all">All</option>{(filterOptions[key]||[]).map(v=><option key={v} value={v}>{v.replace(/_/g," ")}</option>)}</select></label>})}<button className="text-btn" onClick={clear}>Clear Filters</button><button className="text-btn" onClick={()=>setShowFilters(false)}>Hide Filters</button></div>}
  <div className="tcc-table-scroll" role="region" aria-label={(title||moduleKey)+" table"} tabIndex={0}>
   <table className="tcc-data-table"><thead><tr>{chosen.map(c=><th key={c.key} style={c.width?{minWidth:c.width}:undefined}><button onClick={()=>cycleSort(c.key)} aria-label={"Sort by "+c.label} aria-sort={sort===c.key?(descending?"descending":"ascending"):"none"}>{c.label}{sort===c.key?(descending?<ArrowDown size={14}/>:<ArrowUp size={14}/>):<ArrowUpDown size={13}/>}</button></th>)}<th className="tcc-fixed-action">Actions</th></tr></thead>
   <tbody>{shown.map(row=><tr key={row.id} onDoubleClick={()=>onOpen(row)}>{chosen.map(c=><td key={c.key}>{c.render?c.render(row):String(c.get(row)??"—")}</td>)}<td className="tcc-fixed-action"><button className="tcc-table-open" onClick={()=>onOpen(row)}>View</button></td></tr>)}</tbody></table>
   {!shown.length&&<div className="tcc-empty-records">{emptyLabel}<button className="text-btn" onClick={clear}>Clear search and filters</button></div>}
  </div>
  <div className="tcc-table-footer"><div><strong>{count===0?0:start+1}–{Math.min(start+pageSize,count)}</strong> of <strong>{count}</strong> records{count!==rows.length?<span> · filtered from {rows.length} loaded</span>:null}</div><div className="tcc-page-actions"><label>Rows per page<select value={pageSize} onChange={e=>setPageSize(Number(e.target.value))}>{PAGE_SIZES.map(size=><option key={size}>{size}</option>)}</select></label><span>Page {safePage} of {totalPages}</span><button aria-label="Previous page" className="icon-btn" disabled={safePage===1} onClick={()=>setPage(v=>Math.max(1,v-1))}><ChevronLeft size={17}/></button><button aria-label="Next page" className="icon-btn" disabled={safePage===totalPages} onClick={()=>setPage(v=>Math.min(totalPages,v+1))}><ChevronRight size={17}/></button></div></div>
 </div>;
}
