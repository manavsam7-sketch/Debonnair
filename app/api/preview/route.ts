import {NextResponse} from "next/server";
export const maxDuration=120;

function toImage(v:unknown){
  if(typeof v!=="string"||v.length>8500000) throw new Error("Image too large. Please use smaller photos.");
  const m=v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if(!m) throw new Error("Please upload JPG, PNG or WebP images.");
  return v;
}

export async function POST(req:Request){
  try{
    const token=process.env.AI_GATEWAY_API_KEY||process.env.VERCEL_OIDC_TOKEN;
    if(!token) throw new Error("AI Gateway is not connected yet. Add an AI_GATEWAY_API_KEY in Vercel Project Settings → Environment Variables, then redeploy.");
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
    const content:any[]=[{type:"text",text:prompt}];
    for(const f of fabricRefs) content.push({type:"text",text:"Fabric reference for "+f.garment},{type:"image_url",image_url:{url:f.image}});
    content.push({type:"text",text:"Person reference"},{type:"image_url",image_url:{url:person}});
    if(embroidery.length) content.push({type:"text",text:"Embroidery design references"},...embroidery.map((image:string)=>({type:"image_url",image_url:{url:image}})));
    if(buttons.length) content.push({type:"text",text:"Button design references"},...buttons.map((image:string)=>({type:"image_url",image_url:{url:image}})));
    if(bride.length) content.push({type:"text",text:"Bride outfit coordination references"},...bride.map((image:string)=>({type:"image_url",image_url:{url:image}})));
    const images:string[]=[];
    for(let i=0;i<total;i++){
      const response=await fetch("https://ai-gateway.vercel.sh/v1/chat/completions",{
        method:"POST",
        headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({model:"google/gemini-3.1-flash-image-preview",messages:[{role:"user",content:[...content,{type:"text",text:"Variation "+(i+1)+" of "+total+". Keep the same person and fabric accuracy; vary tasteful coordinated details."}]}],modalities:["text","image"],stream:false})
      });
      const raw=await response.text();
      let data:any;
      try{data=JSON.parse(raw)}catch{throw new Error("AI Gateway returned an unexpected response ("+response.status+"). "+raw.slice(0,180))}
      if(!response.ok) throw new Error(data.error?.message||data.message||"AI Gateway request failed ("+response.status+").");
      const generated=data.choices?.[0]?.message?.images||[];
      for(const item of generated){
        const url=item.image_url?.url;
        if(typeof url==="string"&&url.startsWith("data:image/")) images.push(url);
      }
    }
    if(!images.length) throw new Error("The image model returned no image. Please check the AI Gateway model access and try again.");
    return NextResponse.json({images});
  }catch(e){
    console.error("Debonnair preview generation failed:",e);
    return NextResponse.json({error:e instanceof Error?e.message:"Image generation failed."},{status:500});
  }
}
