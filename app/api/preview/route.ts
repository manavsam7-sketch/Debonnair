import {NextResponse} from "next/server";
export const maxDuration=120;

function toImage(v:unknown){
  if(typeof v!=="string"||v.length>8500000) throw new Error("Image too large. Please use smaller photos.");
  const m=v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if(!m) throw new Error("Please upload JPG, PNG or WebP images.");
  return {type:"image" as const, mime_type:m[1], data:m[2]};
}

export async function POST(req:Request){
  try{
    const apiKey=process.env.GEMINI_API_KEY;
    if(!apiKey) throw new Error("Gemini API key is not configured. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables, then redeploy.");
    const b=await req.json();
    const fabrics=(b.fabrics||[]).slice(0,7);
    if(!fabrics.length) throw new Error("No fabric references supplied.");
    const person=toImage(b.person);
    const fabricRefs=fabrics.map((x:any)=>({garment:String(x.garment),image:toImage(x.image)}));
    const embroidery=(b.embroidery||[]).slice(0,4).map(toImage);
    const buttons=(b.buttons||[]).slice(0,4).map(toImage);
    const bride=(b.bride||[]).slice(0,5).map(toImage);
    const total=Math.max(1,Math.min(4,Number(b.variations)||1));
    const prompt="Generate one photorealistic premium menswear full-length editorial portrait of the exact person in the person reference. Preserve identity, face and body proportions. Outfit: "+(b.chosen||[]).join(", ")+". Combination: "+String(b.look)+". Style: "+String(b.style)+". Fit: "+String(b.fit)+". Apply each supplied fabric image only to its matching garment, faithfully preserving its colour, weave, texture, print scale and stripe/check direction. Use embroidery and button references as guidance for placement, motif, material and finish. If bride outfit images are supplied, coordinate the menswear palette, embellishment and formality without copying or competing with the bride. Realistic tailored construction, seams, fit and drape. Additional instructions: "+String(b.notes||"").slice(0,500)+". Premium neutral studio, natural editorial lighting, single image, no text, no collage.";
    const input:any[]=[{type:"text",text:prompt}];
    for(const f of fabricRefs) input.push({type:"text",text:"Fabric reference for "+f.garment},f.image);
    input.push({type:"text",text:"Person reference"},person);
    if(embroidery.length) input.push({type:"text",text:"Embroidery design references"},...embroidery);
    if(buttons.length) input.push({type:"text",text:"Button design references"},...buttons);
    if(bride.length) input.push({type:"text",text:"Bride outfit coordination references"},...bride);
    const images:string[]=[];
    for(let i=0;i<total;i++){
      const response=await fetch("https://generativelanguage.googleapis.com/v1beta/interactions",{
        method:"POST",
        headers:{"x-goog-api-key":apiKey,"Content-Type":"application/json","Api-Revision":"2026-05-20"},
        body:JSON.stringify({
          model:"gemini-3.1-flash-image",
          input:[...input,{type:"text",text:"Variation "+(i+1)+" of "+total+". Keep the same person and fabric accuracy; vary tasteful coordinated details."}],
          response_format:{type:"image",mime_type:"image/jpeg",aspect_ratio:"3:4",image_size:"1K"}
        })
      });
      const raw=await response.text();
      let data:any;
      try{data=JSON.parse(raw)}catch{throw new Error("Google Gemini returned an unexpected response ("+response.status+"). "+raw.slice(0,180))}
      if(!response.ok) throw new Error(data.error?.message||data.message||"Google Gemini request failed ("+response.status+").");
      // Gemini may expose the image through output_image or inside steps[].content[].
      const imageParts:any[]=[];
      if(data.output_image?.data) imageParts.push(data.output_image);
      for(const step of (data.steps||[])){
        for(const part of (step.content||[])){
          if(part.type==="image"&&part.data) imageParts.push(part);
        }
      }
      const generated=imageParts.find((part:any)=>typeof part.data==="string"&&part.data.length);
      if(generated) images.push("data:"+(generated.mime_type||"image/png")+";base64,"+generated.data);
      if(!generated) throw new Error("Gemini completed the request but did not include an image in its response. Response fields: "+Object.keys(data).join(", ")+". Please try again.");
    }
    if(!images.length) throw new Error("Gemini did not return any images. Please try again.");
    return NextResponse.json({images});
  }catch(e){
    console.error("Debonnair preview generation failed:",e);
    return NextResponse.json({error:e instanceof Error?e.message:"Image generation failed."},{status:500});
  }
}
