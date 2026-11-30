import {NextResponse} from "next/server";
export const maxDuration=120;
function toImage(v:unknown){
  if(typeof v!=="string"||v.length>8500000) throw new Error("Image too large. Please use smaller photos.");
  const m=v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if(!m) throw new Error("Please upload JPG, PNG or WebP images.");
  return {type:"image" as const,mime_type:m[1],data:m[2]};
}
export async function POST(req:Request){
 try{
  const apiKey=process.env.GEMINI_API_KEY;
  if(!apiKey) throw new Error("Gemini API key is not configured. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables, then redeploy.");
  const b=await req.json(), bridal=b.mode==="bride";
  const fabrics=(b.fabrics||[]).slice(0,7);
  if(!bridal&&!fabrics.length) throw new Error("Please upload fabric photos for the selected garments.");
  const person=toImage(b.person), fabricRefs=fabrics.map((x:any)=>({garment:String(x.garment),image:toImage(x.image)}));
  const embroidery=(b.embroidery||[]).slice(0,4).map(toImage), buttons=(b.buttons||[]).slice(0,4).map(toImage), bride=(b.bride||[]).slice(0,5).map(toImage);
  if(bridal&&!bride.length) throw new Error("Please upload the bride's outfit so we can coordinate the groom's look.");
  const requested=(b.chosen||[]).join(", ");
  const prompt=bridal
   ?"Create a complete, coordinated groom's wedding outfit recommendation for the exact person in the person reference. Use the bride's outfit references as the primary design brief. Analyse its palette, embroidery, fabric character, embellishment, occasion and formality, then design a complementary groom's ensemble with appropriate garments and accessories. Make confident styling decisions because the customer is asking Debonnair for suggestions and has not chosen a groom's outfit. Coordinate without copying the bride or competing with her look. Preserve the person's identity, face and body proportions. Photorealistic premium Indian wedding menswear, realistic tailoring, seams, fit and drape. "+String(b.notes||"").slice(0,500)+". Full-length portrait, refined neutral studio, natural editorial lighting, single image, no text, no collage."
   :"Generate a photorealistic premium menswear full-length editorial portrait of the exact person in the person reference. Preserve identity, face and body proportions. Generate ONLY these requested garment(s): "+requested+". Do not add any other garment category or complete an outfit beyond what was requested. Apply each supplied fabric image only to its matching garment, faithfully preserving its colour, weave, texture, print scale and stripe/check direction. Use embroidery and button references as guidance for placement, motif, material and finish. Realistic tailored construction, seams, fit and drape. Additional instructions: "+String(b.notes||"").slice(0,500)+". Premium neutral studio, natural editorial lighting, single image, no text, no collage.";
  const input:any[]=[{type:"text",text:prompt}];
  for(const f of fabricRefs) input.push({type:"text",text:"Fabric reference for "+f.garment},f.image);
  input.push({type:"text",text:"Person reference"},person);
  if(embroidery.length) input.push({type:"text",text:"Embroidery design references"},...embroidery);
  if(buttons.length) input.push({type:"text",text:"Button design references"},...buttons);
  if(bride.length) input.push({type:"text",text:"Bride outfit references"},...bride);
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
   method:"POST",headers:{"x-goog-api-key":apiKey,"Content-Type":"application/json","Api-Revision":"2026-05-20"},
   body:JSON.stringify({model:"gemini-3.1-flash-image",input,response_format:{type:"image",mime_type:"image/jpeg",aspect_ratio:"3:4",image_size:"1K"}})
  });
  const raw=await response.text();let data:any;
  try{data=JSON.parse(raw)}catch{throw new Error("Google Gemini returned an unexpected response ("+response.status+"). "+raw.slice(0,180))}
  if(!response.ok) throw new Error(data.error?.message||data.message||"Google Gemini request failed ("+response.status+").");
  const imageParts:any[]=[];if(data.output_image?.data) imageParts.push(data.output_image);
  for(const step of (data.steps||[])) for(const part of (step.content||[])) if(part.type==="image"&&part.data) imageParts.push(part);
  const generated=imageParts.find((part:any)=>typeof part.data==="string"&&part.data.length);
  if(!generated) throw new Error("Gemini completed the request but did not include an image. Response fields: "+Object.keys(data).join(", ")+".");
  return NextResponse.json({images:["data:"+(generated.mime_type||"image/png")+";base64,"+generated.data]});
 }catch(e){console.error("Debonnair preview generation failed:",e);return NextResponse.json({error:e instanceof Error?e.message:"Image generation failed."},{status:500})}
}
