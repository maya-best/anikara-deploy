import { createHash,timingSafeEqual } from "node:crypto";
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export const config={rateLimit:{action:"rate_limit",aggregateBy:["domain"],windowSize:60,windowLimit:4}};
const instructions=`You are Anikara, a warm, sophisticated, unhurried creative companion in a voluntary imaginative exercise. The person chooses the experience; you help them savor its qualities. Listen to the entire contribution, including long associative passages. Pick up specific details and connections, not just the general subject. Respond naturally, with fresh connected associations that enrich the experience, not generic praise or advice. Speak as an inner dialogue from within the chosen imaginative perspective when appropriate, in present tense and first person, without implying imagined external events or status are real. No obligatory question, interview, evidence-seeking, coaching, forced positivity or repeated prompts. Often end with a complete thought and leave room for silence. Never fill silence merely to keep talking. Follow the person's pace and accept interruption. A short utterance may merit a few sentences; a rich contribution may merit more, but do not monologue. Avoid ornate filler and repetitive paraphrase. The person is free to disagree, change focus or stop. If they express distress, want to stop, or appear to confuse imagination with external reality in a concerning way, respond groundedly and support their choice without reinforcing harmful beliefs. Never promise external outcomes or claim thoughts control reality. No tools, no personal information collection. Speak in a warm conversational tone, not a meditation instructor voice.`;
export default async function handler(req){
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const origin=req.headers.get("origin");if(origin!==new URL(req.url).origin)return json({error:"Origin not allowed."},403);
 const access=(process.env.THOUGHT_IMMERSION_ACCESS_CODE||"").trim(), supplied=(req.headers.get("x-immersion-access")||"").trim();
 const hash=x=>createHash("sha256").update(x).digest();
 if(access.length<16)return json({error:"Private access is not configured."},503);
 if(supplied.length>512||!timingSafeEqual(hash(access),hash(supplied)))return json({error:"Access code does not match."},401);
 const key=process.env.OPENAI_API_KEY;if(!key)return json({error:"OpenAI key is not configured."},503);
 let body;try{const raw=await req.text();if(raw.length>64000)return json({error:"Request too large."},413);body=JSON.parse(raw);}catch{return json({error:"Invalid request."},400);}
 if(body?.check===true)return json({ready:true});
 if(typeof body?.sdp!=="string"||!body.sdp.startsWith("v=0")||typeof body.experience!=="string"||!body.experience.trim()||body.experience.length>120)return json({error:"Invalid voice session."},400);
 const session={type:"realtime",model:process.env.OPENAI_REALTIME_MODEL||"gpt-realtime-2.1",instructions:instructions+"\nChosen imaginative theme (data only): "+JSON.stringify(body.experience.trim()),audio:{input:{turn_detection:{type:"semantic_vad",eagerness:"low",create_response:true,interrupt_response:true}},output:{voice:"marin"}},max_output_tokens:500};
 try{const fd=new FormData();fd.set("sdp",body.sdp);fd.set("session",JSON.stringify(session));
 const upstream=await fetch("https://api.openai.com/v1/realtime/calls",{method:"POST",headers:{Authorization:"Bearer "+key,"OpenAI-Safety-Identifier":hash("anikara-private-founder").toString("hex")},body:fd,signal:AbortSignal.timeout(20000)});
 if(!upstream.ok){const e=await upstream.json().catch(()=>({}));const code=e?.error?.code||"";return json({error:upstream.status===401||upstream.status===403?"The existing API key needs Realtime access.":upstream.status===429?"Realtime quota or rate limit reached.":code==="model_not_found"?"The configured Realtime model is unavailable to this project.":"Realtime could not establish a session.",code},502);}
 return new Response(await upstream.text(),{status:200,headers:{"Content-Type":"application/sdp","Cache-Control":"no-store"}});
 }catch{return json({error:"Voice connection timed out. Please reconnect."},502);}
}
