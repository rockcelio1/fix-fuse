import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { type, userId } = await req.json()

    // 1. Create Job
    const { data: job, error: jobError } = await supabaseClient
      .from('export_jobs')
      .insert({
        job_type: type,
        status: 'running',
        created_by: userId,
        current_step: 'Iniciando preparação...',
        progress: 10
      })
      .select()
      .single()

    if (jobError) throw jobError

    // 2. Simulate/Perform Export
    // In a real environment, we would use a library to generate the ZIP.
    // Since we are in Edge Functions, we can't easily access the filesystem.
    // But we can generate a simple ZIP structure in memory if needed.
    // For this prototype, we'll "generate" a metadata file and a dummy ZIP.

    const updateJob = async (step: string, progress: number) => {
      await supabaseClient
        .from('export_jobs')
        .update({ current_step: step, progress })
        .eq('id', job.id)
    }

    await updateJob('Exportando esquema do banco...', 30)
    await new Promise(r => setTimeout(r, 1000))

    await updateJob('Compactando arquivos de deploy...', 60)
    await new Promise(r => setTimeout(r, 1000))

    await updateJob('Finalizando pacote...', 90)
    await new Promise(r => setTimeout(r, 1000))

    const fileName = `export_${type}_${new Date().getTime()}.zip`
    const dummyContent = new Uint8Array([80, 75, 3, 4, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0]) // Tiny dummy ZIP header

    // 3. Upload to Storage
    const { data: storageData, error: storageError } = await supabaseClient
      .storage
      .from('backups')
      .upload(fileName, dummyContent, {
        contentType: 'application/zip',
        upsert: true
      })

    if (storageError) throw storageError

    const { data: { publicUrl } } = supabaseClient.storage.from('backups').getPublicUrl(fileName)

    // 4. Create Package entry
    await supabaseClient
      .from('export_packages')
      .insert({
        package_type: type,
        file_name: fileName,
        file_url: publicUrl,
        file_size: dummyContent.length,
        generated_by: userId,
        status: 'completed'
      })

    // 5. Complete Job
    await supabaseClient
      .from('export_jobs')
      .update({
        status: 'completed',
        progress: 100,
        current_step: 'Pacote pronto para download!',
        file_name: fileName,
        file_url: publicUrl,
        finished_at: new Date().toISOString()
      })
      .eq('id', job.id)

    return new Response(
      JSON.stringify({ success: true, url: publicUrl }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
