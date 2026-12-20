/**
 * Generates a realistic synthetic digital electricity meter JPEG in the browser
 * so "Try Sample Meter" exercises the exact same S3 -> Amazon Rekognition pipeline.
 */
export function generateSampleMeterImage(readingKwh = 4218.5) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      reject(new Error('Could not initialize canvas for sample meter'));
      return;
    }

    // Outer plastic meter casing
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#cbd5e1';
    roundRect(ctx, 50, 40, 860, 460, 32);
    ctx.fill();

    // Inner faceplate
    ctx.fillStyle = '#f8fafc';
    roundRect(ctx, 84, 72, 792, 396, 24);
    ctx.fill();

    // Subtle header markings (small font so Rekognition bbox filter rejects them)
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1-PHASE 2-WIRE AC STATIC ENERGY METER', 120, 122);
    ctx.font = '18px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('240V 50Hz', 840, 122);

    // LCD bezel
    ctx.fillStyle = '#1e293b';
    roundRect(ctx, 132, 162, 696, 198, 18);
    ctx.fill();

    // LCD green-grey glass screen
    ctx.fillStyle = '#d7e2cc';
    roundRect(ctx, 152, 182, 656, 158, 10);
    ctx.fill();

    // Small LCD indicator labels
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CUM', 180, 218);
    ctx.textAlign = 'right';
    ctx.fillText('kWh', 782, 320);

    // Dominant primary kWh reading (tallest bounding box for Rekognition)
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 116px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Number(readingKwh).toFixed(1), 468, 266);

    // Small bottom metadata (filtered out by backend regex/keywords)
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#64748b';
    ctx.font = '18px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('S/N: SW-2026-DEMO', 120, 422);
    ctx.textAlign = 'right';
    ctx.fillText('CLASS 1.0', 840, 422);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode sample meter image'));
          return;
        }
        const file = new File([blob], `sample-meter-${readingKwh}.jpg`, {
          type: 'image/jpeg',
        });
        resolve({
          file,
          previewUrl: canvas.toDataURL('image/jpeg', 0.92),
          readingKwh,
        });
      },
      'image/jpeg',
      0.92
    );
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
