import { NextResponse, type NextRequest } from 'next/server';
import { validarFiguras } from '@/lib/engine/figures/validate';
import { extraerObjetivos } from '@/lib/engine/objetivos';
import type { PaqueteRuta } from '@/lib/engine/types';
import { origenDefiniciones } from '@/lib/engine/validacion';
import { comprobarFormato } from '@/lib/engine/word/export';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { paquete?: PaqueteRuta };
    const paquete = body.paquete;
    if (!paquete || typeof paquete !== 'object' || !paquete.entrada || !paquete.contenido) {
      return NextResponse.json(
        {
          error:
            'Este exportador requiere un JSON completo con entrada y contenido, con actividades de contenido ordenado.',
        },
        { status: 400 }
      );
    }

    comprobarFormato(paquete.contenido);
    validarFiguras(paquete.contenido, Boolean(paquete.entrada.incluir_figuras));

    const objetivos =
      Array.isArray(paquete.objetivos_aprendizaje) && paquete.objetivos_aprendizaje.length > 0
        ? paquete.objetivos_aprendizaje
        : extraerObjetivos(paquete.entrada);

    const origenes = paquete.origen_definiciones ?? origenDefiniciones(paquete.entrada);
    const hasRevision = Boolean(paquete.contenido.revision_docente);
    const minutos =
      paquete.generacion?.minutos_totales ??
      (paquete.contenido.definiciones.horas_pedagogicas ?? 0) * 45;

    const normalized: PaqueteRuta = {
      version: paquete.version || '1.7.0',
      entrada: paquete.entrada,
      objetivos_aprendizaje: objetivos,
      origen_definiciones: origenes,
      generacion: {
        fecha: paquete.generacion?.fecha ?? new Date().toISOString(),
        modelo: paquete.generacion?.modelo ?? 'importado_json',
        modo: paquete.generacion?.modo ?? 'importado',
        fuentes_curriculares: paquete.generacion?.fuentes_curriculares ?? [],
        response_id: paquete.generacion?.response_id ?? null,
        minutos_totales: minutos,
        incluir_revision_docente: hasRevision,
        incluir_figuras: Boolean(paquete.entrada.incluir_figuras),
      },
      contenido: paquete.contenido,
    };

    const { data, error } = await supabase
      .from('learning_routes')
      .insert({
        user_id: user.id,
        id_ruta: paquete.entrada.id_ruta,
        asignatura: paquete.entrada.asignatura,
        curso: paquete.entrada.curso,
        titulo: paquete.contenido.definiciones.titulo,
        estado: 'completado',
        incluir_figuras: Boolean(paquete.entrada.incluir_figuras),
        incluir_revision_docente: hasRevision,
        modelo: normalized.generacion.modelo,
        version: normalized.version,
        entrada: normalized.entrada,
        objetivos_aprendizaje: normalized.objetivos_aprendizaje,
        origen_definiciones: normalized.origen_definiciones,
        fuentes_curriculares: normalized.generacion.fuentes_curriculares ?? [],
        contenido: normalized.contenido,
        paquete_completo: normalized,
        generacion: normalized.generacion,
        minutos_totales: minutos || null,
      })
      .select('id, id_ruta, titulo')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, route: data });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'JSON inválido.' },
      { status: 400 }
    );
  }
}
