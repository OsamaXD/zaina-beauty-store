import {research} from '../_shared/research.ts'
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};


function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}


Deno.serve(async (req:Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({
      success: false,
      error: "Method not allowed.",
    }, 405);
  }

  try {
    // 1. Environment configuration
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY");

    if (!supabaseUrl || !geminiApiKey) {
      return jsonResponse({
        success: false,
        error: "Missing Supabase or Gemini environment configuration.",
      }, 500);
    }

    // 2. Verify administrator session
    const authorization = req.headers.get("Authorization");
    const token = authorization?.replace(/^Bearer\s+/i, "").trim();
    const incomingApiKey = req.headers.get("apikey");
    const apiKey = supabaseAnonKey || incomingApiKey;

    if (!token || !apiKey) {
      return jsonResponse({
        success: false,
        error: "Authentication required. Please sign in again.",
      }, 401);
    }

    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: apiKey,
      },
    });

    if (!authResponse.ok) {
      return jsonResponse({
        success: false,
        error: "Your session is invalid or expired. Please sign in again.",
      }, 401);
    }

    const user = await authResponse.json();

    if (user?.app_metadata?.role !== "admin") {
      return jsonResponse({
        success: false,
        error: "Access denied. Administrator permission is required.",
      }, 403);
    }

    
    const body=await req.json()
    if(body.id && !body.refresh){
      const cached=await fetch(supabaseUrl+'/rest/v1/rpc/zaina_suggestion',{
        method:'POST',headers:{Authorization:'Bearer '+token,apikey:apiKey,'Content-Type':'application/json'},
        body:JSON.stringify({item:body.id,identity:body})
      })
      if(cached.ok){
        const report=await cached.json()
        if(report?.success && report.match==='exact')return jsonResponse(report)
      }
    }
    const report=await research(body)
    if(!report.success || report.match!=='exact'){
      const error=report.status===429?'حصة البحث لدى Gemini غير متاحة حالياً. لم تتغير البيانات.':
        report.status?'تعذر الاتصال بخدمة البحث.':'تعذر توثيق المنتج بنفس المواصفات. تحقق من الاسم والحجم والباركود.'
      return jsonResponse({success:false,error})
    }
    return jsonResponse(report)
  } catch {
    return jsonResponse({success:false,error:'تعذر إكمال البحث. لم تتغير البيانات.'})
  }
})

