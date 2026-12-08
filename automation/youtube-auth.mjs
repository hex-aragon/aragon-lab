// 내 PC에서 한 번만 실행: YouTube 업로드용 refresh token 을 발급받습니다.
//   YT_CLIENT_ID=... YT_CLIENT_SECRET=... node automation/youtube-auth.mjs
// Google Cloud 콘솔 > API 및 서비스 > 사용자 인증 정보 > OAuth 클라이언트 ID(유형: 데스크톱 앱)
// 출력된 refresh token 은 GitHub 저장소 Settings > Secrets 의 YT_REFRESH_TOKEN 에만 넣으세요.
import { createServer } from 'node:http';
import { google } from 'googleapis';

const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) { console.error('YT_CLIENT_ID, YT_CLIENT_SECRET 환경 변수가 필요합니다.'); process.exit(1); }
const PORT = 53682;
const oauth = new google.auth.OAuth2(id, secret, `http://localhost:${PORT}`);
const url = oauth.generateAuthUrl({
  access_type: 'offline', prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly']
});
console.log('\n아래 주소를 브라우저에서 열고 채널 계정으로 로그인하세요:\n\n' + url + '\n');
const server = createServer(async (req, res) => {
  const code = new URL(req.url, `http://localhost:${PORT}`).searchParams.get('code');
  if (!code) { res.end('code 없음'); return; }
  try {
    const { tokens } = await oauth.getToken(code);
    res.end('완료되었습니다. 터미널로 돌아가세요.');
    console.log('YT_REFRESH_TOKEN =', tokens.refresh_token || '(발급되지 않음: 앱 권한을 해제한 뒤 다시 시도)');
  } catch (e) { res.end('실패: ' + e.message); console.error(e.message); }
  server.close();
});
server.listen(PORT);
