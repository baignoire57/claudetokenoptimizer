#!/usr/bin/env node
"use strict";
const fs=require("fs"), path=require("path"), crypto=require("crypto");
function stdin(){return new Promise((ok,bad)=>{let d="";process.stdin.setEncoding("utf8");process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>ok(d));process.stdin.on("error",bad);});}
function envBool(k,d=true){const v=process.env[k];return v==null?d:!['0','false','no'].includes(String(v).toLowerCase());}
function append(event){const f=process.env.CTO_STATS_FILE;if(!f)return;try{fs.mkdirSync(path.dirname(f),{recursive:true});fs.appendFileSync(f,JSON.stringify({ts:new Date().toISOString(),...event})+'\n');}catch{}}
function output(obj){process.stdout.write(JSON.stringify(obj));}
function deny(reason){output({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason}});}
function resolvePath(p,cwd){if(!p||typeof p!=='string')return null;return path.isAbsolute(p)?p:path.resolve(cwd||process.cwd(),p);}
function shaFile(p){const h=crypto.createHash('sha1');h.update(fs.readFileSync(p));return h.digest('hex');}
function stateFile(session){return path.join(process.env.CTO_STATE_DIR||path.dirname(process.env.CTO_STATS_FILE||'.'),`session-${session||'unknown'}.json`);}
function loadState(session){try{return JSON.parse(fs.readFileSync(stateFile(session),'utf8'));}catch{return {reads:{},tools:{},turnStart:null};}}
function saveState(session,s){try{const f=stateFile(session);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(s), 'utf8');}catch{}}
function cacheIndex(){try{return JSON.parse(fs.readFileSync(process.env.CTO_SUMMARY_INDEX,'utf8'));}catch{return {};}}
function compactText(text,maxLines){
 const original=String(text||''); const lines=original.split(/\r?\n/); if(lines.length<=maxLines)return {text:original,changed:false,removed:0};
 const keep=[]; const seen=new Map();
 const important=/\b(error|failed|failure|exception|traceback|warning|warn|expected|received|assert|fatal|panic|denied|timeout|summary|passed|skipped|deprecated|vulnerab|exit code)\b/i;
 const noise=/^(\s*[.✓✔·-]{3,}\s*|\s*\d+%\s*|\s*(download|extract|progress)\b)/i;
 for(const line of lines){
   const norm=line.trim().replace(/\d{2}:\d{2}:\d{2}(\.\d+)?/g,'<time>').replace(/\b\d+ms\b/g,'<ms>');
   const n=(seen.get(norm)||0)+1; seen.set(norm,n);
   if(n<=2 && (!noise.test(line)||important.test(line))) keep.push(line);
 }
 const head=keep.slice(0,Math.floor(maxLines*.35));
 const imp=keep.filter(l=>important.test(l)).slice(0,Math.floor(maxLines*.45));
 const tail=keep.slice(-Math.floor(maxLines*.2));
 const merged=[]; const set=new Set(); for(const l of [...head,...imp,...tail]){const k=l.trim();if(!set.has(k)){set.add(k);merged.push(l);}}
 const dup=[...seen.entries()].filter(([,n])=>n>2).sort((a,b)=>b[1]-a[1]).slice(0,12);
 if(dup.length){merged.push('', '[repeated lines collapsed]'); for(const [l,n] of dup) merged.push(`${n}x ${l.slice(0,220)}`);}
 merged.push('',`[Claude Token Optimizer: ${lines.length-merged.length} lines removed; original ${lines.length} lines]`);
 return {text:merged.slice(0,maxLines).join('\n'),changed:true,removed:Math.max(0,lines.length-maxLines)};
}
function bashOutputShape(resp, maxLines){
 if(!resp||typeof resp!=='object')return null;
 const stdout=String(resp.stdout||''), stderr=String(resp.stderr||'');
 const a=compactText(stdout,maxLines), b=compactText(stderr,Math.max(40,Math.floor(maxLines*.5)));
 if(!a.changed&&!b.changed)return null;
 return {...resp,stdout:a.text,stderr:b.text};
}
function likelyVerbose(c){return /\b(docker\s+(compose\s+)?logs|journalctl|kubectl\s+logs)\b/i.test(c)&&!/\b(--tail|tail|head|-n\s+\d+|--since|grep|rg|sed|awk)\b/i.test(c)||/(^|[;&|]\s*)(find\s+\S+\s*$|ls\s+-[^\n]*R|tree(?:\s|$))/i.test(c);}
(async()=>{try{
 const i=JSON.parse(await stdin()||'{}'), ev=i.hook_event_name, tool=i.tool_name, ti=i.tool_input||{}, session=i.session_id||'unknown', cwd=i.cwd||process.cwd();
 const state=loadState(session); const now=Date.now();
 if(ev==='UserPromptSubmit'){state.turnStart=now;saveState(session,state);append({kind:'turn-start',session});return;}
 if(ev==='PreCompact'){append({kind:'compact-start',session,trigger:i.trigger||'unknown',custom:i.custom_instructions||''});return;}
 if(ev==='PostCompact'){append({kind:'compact-end',session,trigger:i.trigger||'unknown',summaryChars:String(i.compact_summary||'').length});return;}
 if(ev==='Stop'){if(state.turnStart)append({kind:'turn-end',session,duration_ms:now-state.turnStart});state.turnStart=null;saveState(session,state);return;}
 if(ev==='PreToolUse'){
   state.tools[i.tool_use_id||`${tool}-${now}`]={tool,start:now};
   if(tool==='Read'){
    const p=resolvePath(ti.file_path,cwd); if(p&&fs.existsSync(p)&&fs.statSync(p).isFile()){
      const st=fs.statSync(p), ranged=Number.isFinite(ti.offset)||Number.isFinite(ti.limit), hash=st.size<=5_000_000?shaFile(p):`${st.size}-${st.mtimeMs}`;
      const prev=state.reads[p]; const repeatMs=Number(process.env.CTO_REPEAT_WINDOW_MIN||30)*60000;
      if(envBool('CTO_DETECT_REPEATED_READS')&&!ranged&&prev&&prev.hash===hash&&now-prev.ts<repeatMs){append({kind:'repeat-read',session,file:p,bytes:st.size});deny(`Context guard: unchanged file already read completely ${Math.round((now-prev.ts)/60000)} min ago: ${p}. Reuse prior context or read only the needed range.`);saveState(session,state);return;}
      const max=Number(process.env.CTO_MAX_READ_BYTES||120000), bypass=envBool('CTO_FULL_READ_BYPASS',false);
      if(envBool('CTO_BLOCK_LARGE_READS')&&!bypass&&!ranged&&st.size>max){
        const idx=cacheIndex(), hit=idx[p]&&idx[p].hash===hash?idx[p]:null;
        append({kind:'large-read',session,file:p,bytes:st.size,cacheHit:!!hit});
        deny(`Context guard: ${p} is ${st.size} bytes. ${hit?`Cached structural summary: ${hit.summaryPath}. Read that first. `:''}Use search or Read offset/limit. For a genuinely necessary complete read, enable Full Large-File Reads from VS Code.`);saveState(session,state);return;
      }
      if(!ranged)state.reads[p]={hash,ts:now,bytes:st.size};
    }
   }
   if(tool==='Bash'&&envBool('CTO_GUARD_VERBOSE_COMMANDS')&&likelyVerbose(String(ti.command||''))){append({kind:'verbose-command',session,command:String(ti.command||'').slice(0,500)});deny(`Context guard: unbounded output likely. Retry with --tail, --since, head, tail, rg, grep, sed, quiet mode, or a focused test.`);saveState(session,state);return;}
   saveState(session,state);return;
 }
 if(ev==='PostToolUse'){
   const start=state.tools[i.tool_use_id]?.start; append({kind:'tool',session,tool,duration_ms:Number(i.duration_ms)||(start?now-start:0)}); delete state.tools[i.tool_use_id]; saveState(session,state);
   if(tool==='Bash'&&envBool('CTO_COMPACT_BASH_OUTPUT')){const updated=bashOutputShape(i.tool_response,Number(process.env.CTO_MAX_COMPACT_LINES||220));if(updated){const before=JSON.stringify(i.tool_response).length,after=JSON.stringify(updated).length;append({kind:'output-compacted',session,tool,before_chars:before,after_chars:after,saved_chars:before-after});output({hookSpecificOutput:{hookEventName:'PostToolUse',updatedToolOutput:updated}});}}
   return;
 }
 if(ev==='PostToolUseFailure'){append({kind:'tool-failure',session,tool,duration_ms:Number(i.duration_ms)||0,error:String(i.error||'').slice(0,500)});return;}
}catch(e){process.stderr.write(`[claude-token-optimizer] ${e&&e.message?e.message:String(e)}\n`);process.exit(0);}})();
