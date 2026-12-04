import { createClientFromRequest } from 'npm:@base44/sdk@0.8.64';

/**
 * Rental Condition Compare
 * Compares handover (original) photos vs return (current) photos of a rented
 * product using a vision-capable LLM, and returns a structured damage report.
 *
 * Input:
 *   { rental_id?: string, handover_images?: string[], return_images?: string[] }
 * If rental_id is provided, handover_images are loaded from the rental record
 * (return_images must still be supplied by the caller).
 *
 * Returns:
 *   { success, damaged, severity, damage_description, affected_parts,
 *     confidence, recommendation, suggested_damage_charge }
 */
export default async function(req) {
  let base44, user;
  try {
    base44 = createClientFromRequest(req);
    user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { rental_id, handover_images, return_images } = body;

    let handover = Array.isArray(handover_images) ? handover_images.filter(Boolean) : [];
    let returns = Array.isArray(return_images) ? return_images.filter(Boolean) : [];

    // If a rental_id is given, load the stored handover images from the record.
    if (rental_id) {
      const rental = await base44.entities.Rental.get(rental_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!rental) return Response.json({ error: 'Rental not found' }, { status: 404 });
      if (Array.isArray(rental.handover_images)) {
        handover = handover.length ? handover : rental.handover_images.filter(Boolean);
      }
    }

    if (handover.length === 0) {
      return Response.json({ error: 'No handover (original) photos available to compare.' }, { status: 400 });
    }
    if (returns.length === 0) {
      return Response.json({ error: 'No return photos uploaded yet. Capture return condition photos first.' }, { status: 400 });
    }

    // Cap the number of images sent to the LLM to keep the call bounded.
    const maxPerSide = 4;
    const handoverSet = handover.slice(0, maxPerSide);
    const returnSet = returns.slice(0, maxPerSide);
    const handoverCount = handoverSet.length;
    const returnCount = returnSet.length;
    const file_urls = [...handoverSet, ...returnSet];

    const prompt = [
      'You are a jewellery / rental product condition inspector.',
      `The FIRST ${handoverCount} image(s) show the product condition at the time of HANDOVER (rental start).`,
      `The NEXT ${returnCount} image(s) show the product condition at the time of RETURN.`,
      'Compare the return photos against the handover photos and identify any new damage,',
      'breakage, missing parts, scratches, dents, tarnishing, deformation, or missing stones/pieces',
      'that were NOT present at handover. Ignore lighting and angle differences.',
      '',
      'Return a strict JSON object with this schema:',
      '{ "damaged": boolean, "severity": "none"|"minor"|"moderate"|"severe",',
      '  "damage_description": string (short, specific; "No new damage detected" if none),',
      '  "affected_parts": string[] (list of affected components, empty if none),',
      '  "confidence": number (0-100),',
      '  "recommendation": string (action to take: e.g. "No charge", "Minor cleaning charge",',
      '    "Repair charge applicable", "Major repair / replacement charge"),',
      '  "suggested_damage_charge": string ("none"|"low"|"medium"|"high") }',
    ].join('\n');

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      file_urls,
      response_json_schema: {
        type: 'object',
        properties: {
          damaged: { type: 'boolean' },
          severity: { type: 'string', enum: ['none', 'minor', 'moderate', 'severe'] },
          damage_description: { type: 'string' },
          affected_parts: { type: 'array', items: { type: 'string' } },
          confidence: { type: 'number' },
          recommendation: { type: 'string' },
          suggested_damage_charge: { type: 'string', enum: ['none', 'low', 'medium', 'high'] },
        },
        required: ['damaged', 'severity', 'damage_description', 'affected_parts', 'confidence', 'recommendation', 'suggested_damage_charge'],
      },
    });

    // Normalize the response into a clean object (InvokeLLM with schema returns a dict).
    const report = {
      damaged: !!result.damaged,
      severity: result.severity || 'none',
      damage_description: result.damage_description || 'No new damage detected',
      affected_parts: Array.isArray(result.affected_parts) ? result.affected_parts : [],
      confidence: typeof result.confidence === 'number' ? Math.round(result.confidence) : 0,
      recommendation: result.recommendation || '',
      suggested_damage_charge: result.suggested_damage_charge || 'none',
    };

    return Response.json({ success: true, report, compared: { handover: handoverCount, return: returnCount } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}