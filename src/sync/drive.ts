/** 使用者自己的 Google 雲端硬碟，只用得到這個 app 的隱藏資料夾。 */
export interface DriveFile {
  id: string;
  name: string;
  md5Checksum?: string;
}
export class DriveError extends Error {
  readonly status: number;
  /** Drive API 還沒打開。 */
  readonly closed: boolean;
  constructor(status: number, body: string) {
    super(`Google 雲端硬碟 ${status}：${body.slice(0, 300)}`);
    this.status = status;
    this.closed = status === 403 && /accessNotConfigured|SERVICE_DISABLED/.test(body);
  }
}

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const answer = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (!answer.ok) throw new DriveError(answer.status, await answer.text());
  return answer;
}
const through = (blob: Blob, change: CompressionStream | DecompressionStream) => new Response(blob.stream().pipeThrough(change));

export async function listFiles(token: string): Promise<DriveFile[]> {
  const query = new URLSearchParams({ spaces: 'appDataFolder', fields: 'files(id,name,md5Checksum)', pageSize: '100' });
  return ((await (await call(token, `${API}/files?${query}`)).json()) as { files: DriveFile[] }).files;
}
export async function readFile(token: string, id: string): Promise<string> {
  return through(await (await call(token, `${API}/files/${id}?alt=media`)).blob(), new DecompressionStream('gzip')).text();
}
/** 沒有 id 就建一個新檔。 */
export async function writeFile(token: string, name: string, content: string, id?: string): Promise<void> {
  const target = id ?? ((await (await call(token, `${API}/files?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: ['appDataFolder'] }),
  })).json()) as { id: string }).id;
  const body = await through(new Blob([content]), new CompressionStream('gzip')).blob();
  await call(token, `${UPLOAD}/files/${target}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/gzip' }, body });
}
/** 下次直接用同一個帳號，不必再選。 */
export async function whoAmI(token: string): Promise<string> {
  return ((await (await call(token, `${API}/about?fields=user(emailAddress)`)).json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? '';
}
