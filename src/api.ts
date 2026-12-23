export type User = { id: number; name: string; email: string; role: string; status: string; username: string; bio: string; avatar_url: string; cover_url: string; location: string; website: string; visibility: string; default_audience: string; language: string; theme: string; followers: number; following: number; friends: number; education?: string; workplace?: string; city?: string; hometown?: string; verified?: boolean; admin_role?: string; profile_url?: string; featured_post_id?: number | null; dob?: string; gender?: string; email_verified?: boolean; pro_mode?: boolean };
export type Post = { id: number; author_id: number; type: string; body: string; title: string; description: string; hashtags: string; headline: string; category: string; place: string; media_url: string; media_kind: string; audience: string; group_id: number | null; page_id: number | null; views: number; created_at: string; author: User | null; page_name: string; group_name: string; reaction_counts: Record<string, number>; reaction_total: number; my_reaction: string | null; comment_count: number; share_count: number; saved: boolean; feeling?: string; checkin?: string; bg_color?: string; captions?: string; pinned?: number; publish_state?: string; scheduled_at?: string; poll?: any;
  quality_urls?: { sd?: string; hd?: string } | string; caption_vtt_url?: string; trim_start?: number; trim_end?: number;
  cover_url?: string; remix_of_id?: number | null; media_urls?: string[] | string;
  link_url?: string; link_title?: string; link_description?: string; link_image?: string;
  shared_from_id?: number | null; shared_post?: { id: number; author_name: string; headline: string; title: string; body: string; media_url: string; media_kind: string; type: string } | null;
  album_id?: number | null; album_name?: string; ai_label?: number; music_url?: string; music_label?: string;
  tagged_users?: { id: number; name: string }[];
  fb_crosspost?: number; fb_status?: string; fb_post_id?: string; fb_source?: string; fb_source_id?: string };

let token = localStorage.getItem('js_token') || '';
export const getToken = () => token;
export function setToken(t: string) { token = t; if (t) localStorage.setItem('js_token', t); else localStorage.removeItem('js_token'); }

export async function api<T = any>(path: string, method = 'GET', body?: any): Promise<T> {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'সমস্যা হয়েছে');
  return data as T;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
// Client-side image compression/resize before upload (max 1600px, JPEG q0.85).
export async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 300 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900 * 1024) return file;
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
export async function uploadFile(file: File): Promise<{ url: string; kind: string }> {
  const f = await compressImage(file);
  const dataUrl = await fileToDataUrl(f);
  return api('/upload', 'POST', { dataUrl, filename: f.name, name: f.name, mime: f.type });
}
export const REACTIONS: [string, string, string][] = [
  ['like', '👍', 'লাইক'], ['love', '❤️', 'ভালোবাসা'], ['care', '🥰', 'যত্ন'],
  ['haha', '😂', 'হাসি'], ['wow', '😮', 'অবাক'], ['sad', '😢', 'দুঃখ'], ['angry', '😡', 'রাগ'],
];
