const OWNER_ID = /^[A-Za-z0-9_-]{1,128}$/;
const TASK_ID = /^[-A-Za-z0-9_]{20}$/;
const ACCEPTED_IMAGES = new Set(['image/jpeg','image/png','image/webp']);

export function assignmentRoute(url) {
  const owner = url.searchParams.get('guru');
  const id = url.searchParams.get('tugasan');
  return owner && id && OWNER_ID.test(owner) && TASK_ID.test(id) ? {owner,id} : null;
}

export function classroomLink(input) {
  if (!input) return '';
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && url.host === 'classroom.google.com' && !url.username && !url.password) {
      return url.href;
    }
  } catch {}
  return '';
}

export async function prepareImage(file) {
  if (!ACCEPTED_IMAGES.has(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Pilih gambar JPEG, PNG atau WebP yang lebih kecil daripada 12 MB.');
  }
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode().catch(() => { throw new Error('Fail gambar tidak dapat dibuka.'); });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const largest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const maxDimension of [1200, 850, 600]) {
      const scale = Math.min(1, maxDimension / largest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [.82, .64, .46]) {
        const encoded = canvas.toDataURL('image/jpeg', quality);
        if (encoded.startsWith('data:image/jpeg;base64,') && encoded.length <= 250000) return encoded;
      }
    }
    throw new Error('Gambar masih terlalu besar. Cuba gambar yang lebih kecil.');
  } finally {
    URL.revokeObjectURL(source);
  }
}
