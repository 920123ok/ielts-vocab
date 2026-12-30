# 雅思單字簿

用間隔重複（FSRS）背雅思單字的網頁 app。可以裝到手機主畫面，離線也能用。資料存在你的裝置上，沒有後端，也不用登入。

目前可以用：50 張示範卡、單字卡瀏覽（點一下看解釋、左右滑換張）、快速搜尋（按 `/`，拼錯一兩個字母也找得到）、兩種內建英式發音、離線使用，以及每日複習（FSRS 排程、可調整每日新字上限、可復原評分），還有精讀：從文章庫挑分級文章，或匯入 EPUB、PDF、Word、簡報、網頁檔、照片，或貼上文章，點字看它在句子裡的意思，看難句解析（標 B2、C1、C2 三級），把生字加入單字卡。「統計」頁有每天學習時間的熱力圖、記得率、長期記憶的張數、閱讀字數和查字次數。

## 文章庫

七個來源的真人英文文章，分入門、進階、挑戰三級，每天自動更新。B2、C1、C2 的字用不同顏色標出來，部分文章有中文對照。來源、授權和挑選規則寫在 [docs/plan.md](docs/plan.md#文章庫)。

```bash
node scripts/library/build.ts            # 照每天的配額抓新文章
node scripts/library/build.ts fym=10     # 只抓一個來源，指定篇數
```

GitHub 會停掉 60 天沒有活動的 repo 的排程。停了就到 **Actions → 更新文章庫** 按 **Enable workflow**。

## 精讀的註解

示範文章的註解是自己寫的，不用設定。自己匯入的書和文章由 Google Gemini 註解，要用你自己的 API 金鑰：

1. 到 [Google AI Studio](https://aistudio.google.com/apikey) 建立金鑰。
2. 在 app 的「設定 → Gemini 註解」貼上。
3. 同一頁可以選模型，預設 Gemini 4 Helium。Neon 和 Carbon 只接受有開通付費的金鑰。

金鑰、書和註解只存在你的裝置。每本書第一次註解前，app 會先說明內容會傳給 Google，你按同意後才會送出。文章庫的文章本來就公開，不會再問。免費版金鑰送出的內容，Google 會用來改進產品。防拷的電子書不能匯入。

## 開發

需要 Node.js 24 以上。

```bash
npm ci
npm run dev      # 開發伺服器
npm test         # 單元測試
npm run e2e      # 瀏覽器測試（第一次先跑 npx playwright install chromium）
npm run build    # 輸出到 dist/
```

## 重做內建發音

示範卡的錄音放在 `public/audio/`，用 Kokoro-82M 在自己的電腦上產生，不會連到語音服務。改了示範卡的單字或例句，要重做錄音。需要 ffmpeg。

```bash
cd scripts/audio
npm install
node generate.mjs bf_emma      # 英式女聲
node generate.mjs bm_george    # 英式男聲
```

腳本會用語音辨識檢查每段錄音，最後列出聽起來不對的字。

## 重做聽力示範

聽力題目在 `src/data/listen-quiz.txt`，每題都記下答案出自哪一句。

Part 1 到 4 的題目由 `tests/quiz.test.ts` 照下面的規矩檢查。規矩整理自雅思官方公開的樣題（[機考樣題](https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test)、[2023 樣題集](https://ielts.org/cdn/Sample-tests/ielts-listening-sample-tasks-2023.pdf)、[考試調整用樣卷](https://ielts.org/cdn/ielts-access-arrangements-sample-tests/ielts-listening-extra-time/ielts-listening-access-arrangements-extra-time-question-paper.pdf)）和 [Field (2008)](https://ielts.org/cdn/Research/cognitive-validity-of-lecture-based-question-in-ielts-listening-paper-field-2008.pdf)：

- 每段 10 題，順序跟著錄音。
- 三個選項在錄音裡都提到過，錯的選項也要標出是哪一句。
- 題目換句話說；填空的答案照錄音原字。
- 選項庫、配對、選兩個都多給幾個用不到的選項。
- 字數限制照答案算，寫法跟考卷一樣。

2026 年 12 月起的新稿子再加兩條，數字是把官方題目逐題數出來的：

- 稿子至少 500 個字。官方 2023 樣題集 44 題配 3,105 個字，平均一題 71 個字。
- 填空至少一半有陷阱，寫成 `[答案 @ 錄音片段 ~ 陷阱]`，也就是答案附近出現的同類字。雅思官方樣題 28 格裡有 7 格這樣出，劍橋 [B1](https://www.cambridgeenglish.org/images/168150-b1-preliminary-teachers-handbook.pdf)、[B2](https://www.cambridgeenglish.org/images/167791-b2-first-handbook.pdf)、[C1](https://www.cambridgeenglish.org/images/167804-c1-advanced-handbook.pdf)、[C2](https://www.cambridgeenglish.org/Images/168194-c2-proficiency-teachers-handbook.pdf) （含 B1 校園版）的公開樣卷 57 格裡有 45 格，所以這裡比官方樣題難一點。

先寫題目，再寫稿子。[Green 和 Hawkey (2010)](https://ielts.org/cdn/Research/investigation-of-process-of-writing-academic-reading-test-items-for-ielts-green-et-al-2010.pdf) 引用的研究發現，有經驗的命題老師這樣做，還會往稿子裡加干擾的資訊。

題目和錄音稿都是自己寫的，官方題目只放連結。

UBC、牛津、MIT、耶魯錄音的稿子在 `scripts/listen/ubc.txt`、`oxford.txt`、`mit.txt`、`yale.txt`。

雅思題型的稿子在 `scripts/listen/talks.txt`，自己寫的，用同一套 Kokoro 錄音。VOA 的音檔直接從 VOA 播放，這裡只存每句的時間：先聽寫出每個字的時間，再對回官方稿子，對不上 85% 的不收。

```sh
cd scripts/audio && npm install
node ../listen/talks.mjs                      # 稿子變成 public/listen/*.mp3 和每句的時間
node ../listen/hear.mjs <放 VOA mp3 的資料夾>
cd ../.. && node scripts/listen/index.ts <同一個資料夾> <清單 json>
```

## 手機和電腦同步

`src/sync/`。每台裝置把自己的學習紀錄寫成一個檔，放在使用者自己的 Google 雲端硬碟（app 專屬的隱藏資料夾），再讀別台的檔合併。每台只寫自己的檔，所以不會互相蓋掉。

- 會同步：單字卡和進度、複習紀錄、學習時間、考題和聽力成績。
- 不會同步：書、文章、作文、PDF、音檔、設定、Gemini 金鑰。
- 權限只有 `drive.appdata`，看不到硬碟裡其他檔案。沒有伺服器，資料只在裝置和 Google 之間傳。
- 識別碼填在 `src/sync/google.ts` 的 `CLIENT`，可以公開，但只能登入申請它的那個 Google 帳號。自己架一份的人要換成自己的；清空的話，設定裡不會出現同步。

## 從考題網站帶進題本

`src/exam/web.ts` 有一段書籤程式。使用者在考題頁按書籤，瀏覽器把那一頁和解答頁打包，放在網址的 `#` 後面開啟 app；這段內容不會傳到網路上，只存進那台裝置的 IndexedDB。

- 內容只留白名單裡的標籤，屬性全部重寫，網頁的程式進不來。
- 目前看得懂 ieltsonlinetests.com。要加別的網站，在 `readTest` 認它的寫法，書籤不用重裝。
- 官方考題只在 `src/exam/official.ts` 記網址，按了才從 IDP 下載到那台裝置。
- 考題是別人的，不放進這個 repo。`e2e/fixtures/site.html` 是自己編的。

## 重做小圖

小圖放在 `public/pics/`。示範卡用哪張圖寫在 `src/data/word-pics.ts`，文章由程式照標題和內文挑。

```bash
cd scripts/pics
npm install
node generate.mjs
```

## 部署到 GitHub Pages

1. Free 帳號的 repo 要設為 Public。
2. 到 repo 的 **Settings → Pages**，把 **Source** 設為 **GitHub Actions**，只需設定一次。
3. 合併到 `main`。`.github/workflows/deploy.yml` 會先跑測試，通過後部署。
4. 網址是 `https://<帳號>.github.io/ielts-vocab/`。

repo 改名時，要同步修改 `vite.config.ts` 和 `playwright.config.ts` 裡的 `/ielts-vocab/`。

## 安裝到裝置

- **安卓手機**：用 Chrome 開啟網址，按「安裝到這台裝置」，或從選單選「加到主畫面」。
- **電腦**：用 Chrome 或 Edge 開啟網址，按「安裝到這台裝置」，或按網址列右側的安裝圖示。

## 素材來源

- 範文和雅思題型的聽力稿：AI 撰寫，不是官方內容。原稿在 `src/data/essay-models.txt`、`scripts/listen/talks.txt`
- 改作文：[ELLIPSE Corpus](https://github.com/scrosseye/ELLIPSE-Corpus)（Crossley 等，2023），CC BY 4.0，選六篇，只調整過空白
- 聽力示範：[VOA Learning English](https://learningenglish.voanews.com/)，公有領域
- 聽力的大學教材：[UBC Okanagan School of Education](https://education.ok.ubc.ca/research-partnerships/english-as-an-additional-language/eal-oer/)（Ronan Scott 等），[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。剪出八段、調整音量、照錄音修正稿子，並加上題目；`public/listen/` 裡這八段和它們的題目同樣以 CC BY-NC-SA 4.0 釋出
- 聽力的牛津大學演講：[Oxford Podcasts](https://podcasts.ox.ac.uk/creative-commons-episodes)，[CC BY-NC-SA 2.0 UK](https://creativecommons.org/licenses/by-nc-sa/2.0/uk/)。Lindsay Turnbull《Back Garden Biology》六段（[One is the magic number](https://podcasts.ox.ac.uk/one-magic-number)、[Interview with a Vampire](https://podcasts.ox.ac.uk/interview-vampire)、[Why is the world green?](https://podcasts.ox.ac.uk/why-world-green)、[Stop the pigeon? Never!](https://podcasts.ox.ac.uk/stop-pigeon-never)、[Three little birds](https://podcasts.ox.ac.uk/three-little-birds)、[Seeing the Wood for the Trees](https://podcasts.ox.ac.uk/seeing-wood-trees)）；《Botanic Garden Chemistry Audio Tour》四段（[Gem Toes](https://podcasts.ox.ac.uk/08-chemistry-decaffeination)、[Ed Anderson](https://podcasts.ox.ac.uk/07-many-tastes-ginger)、[Ed Anderson](https://podcasts.ox.ac.uk/09-hottest-plant-world)、[James McCullagh](https://podcasts.ox.ac.uk/14-caramel-tree)）；Emily Hudson《What is Cultural Heritage Law?》[一段](https://podcasts.ox.ac.uk/42-emily-hudson-what-cultural-heritage-law)；2026 年的五段（[The Skills That Win in an AI Job Market](https://podcasts.ox.ac.uk/skills-win-ai-job-market)、[Steven Howard: Children's self-regulation in a time of demanding technology](https://podcasts.ox.ac.uk/steven-howard-childrens-self-regulation-time-demanding-technology)、[Digital News Report 2026, Episode 5](https://podcasts.ox.ac.uk/digital-news-report-2026-episode-5-growing-importance-online-news-video)、[Can AI Solve Snakebite? With Dr Timothy Jenkins](https://podcasts.ox.ac.uk/can-ai-solve-snakebite-dr-timothy-jenkins)、[The role of songs in languages learning](https://podcasts.ox.ac.uk/role-songs-languages-learning)）。剪接、調整音量、整理稿子，並加上題目；這十六段和它們的題目以同樣條款釋出
- 聽力的大學影片：用 YouTube 嵌入播放，不下載也不改作。影片取自[名古屋大學 Studium Generale](https://ocw.nagoya-u.jp/en/courses/1041-studium-generale-2026-spring-2026/)、[TU Delft OpenCourseWare](https://ocw.tudelft.nl/)、[UCI Open](https://open.uci.edu/) 和 [CMU CS Learn](https://www.cs.cmu.edu/learn/)、[Sydney Ideas](https://www.sydney.edu.au/engage/events-sponsorships/sydney-ideas.html)、[Knowledge at Wharton](https://knowledge.wharton.upenn.edu/videos/)、[Gresham College](https://www.gresham.ac.uk/watch-now)、麥基爾、滑鐵盧、澳洲國立和慕尼黑工業大學的網頁，清單在 `src/data/lectures.txt`
- 聽力的 MIT 公開課：[MIT OpenCourseWare](https://ocw.mit.edu/)，[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。Thomas Kochan 等《Shaping the Future of Work》五段（[Interview with Erik Brynjolfsson](https://ocw.mit.edu/courses/res-15-003-shaping-the-future-of-work-15-662x-spring-2016/resources/video-interview-with-erik-brynjolfsson-0/)、[Early Childhood Education for All](https://ocw.mit.edu/courses/res-15-003-shaping-the-future-of-work-15-662x-spring-2016/resources/video-early-childhood-education-for-all/)、[What Occupations are Growing?](https://ocw.mit.edu/courses/res-15-003-shaping-the-future-of-work-15-662x-spring-2016/resources/video-what-occupations-are-growing-0/)、[History of Work](https://ocw.mit.edu/courses/res-15-003-shaping-the-future-of-work-15-662x-spring-2016/resources/video-history-of-work/)、[Emerging Forms of Work](https://ocw.mit.edu/courses/res-15-003-shaping-the-future-of-work-15-662x-spring-2016/resources/video-emerging-forms-of-work-0/)）；Amit Gandhi《Exploring Fairness in Machine Learning》一段（[Background](https://ocw.mit.edu/courses/res-ec-001-exploring-fairness-in-machine-learning-for-international-development-spring-2020/resources/exploring-fairness-in-machine-learning-background/)）；Patrick Winston《How to Speak》一段（[How to Speak](https://ocw.mit.edu/courses/res-tll-005-how-to-speak-january-iap-2018/resources/how-to-speak-1/)）；Nancy Kanwisher《The Human Brain》（2019）三段（[第 1 講](https://ocw.mit.edu/courses/9-13-the-human-brain-spring-2019/resources/lecture-1-introduction/)兩段、[第 16 講](https://ocw.mit.edu/courses/9-13-the-human-brain-spring-2019/resources/lecture-16-music/)）；Jonathan Gruber《Public Finance and Public Policy》（2024）[第 1 講](https://ocw.mit.edu/courses/14-41-public-finance-and-public-policy-fall-2024/resources/ocw_1441_lec01_2024sep04_mp4/)；R. Scott Kemp《Social Problems of Nuclear Energy》（2025）[第 1 講](https://ocw.mit.edu/courses/22-04j-social-problems-of-nuclear-energy-fall-2025/resources/mit22_04f25_lec01_1080p_mp4/)；Arnaud Costinot《Seven Questions About Tariffs That Everyone Should Know the Answer To》[一段](https://ocw.mit.edu/courses/res-14-004-seven-questions-about-tariffs-that-everyone-should-know-the-answer-to-january-iap-2026/)。剪接、只取聲音、調整音量，並加上題目；這十三段和它們的題目以同樣條款釋出
- 聽力的耶魯公開課：[Open Yale Courses](https://oyc.yale.edu/)，[CC BY-NC-SA 3.0 US](https://creativecommons.org/licenses/by-nc-sa/3.0/us/)，2026 年 12 月取用。Frank Snowden《Epidemics in Western Society Since 1600》[第 11 講](https://oyc.yale.edu/history/hist-234/lecture-11)、Paul Bloom《Introduction to Psychology》[第 6 講](https://oyc.yale.edu/psychology/psyc-110/lecture-6)、John Wargo《Environmental Politics and Law》[第 14 講](https://oyc.yale.edu/environmental-studies/evst-255/lecture-14)、Kelly Brownell《The Psychology, Biology and Politics of Food》[第 2 講](https://oyc.yale.edu/psychology/psyc-123/lecture-2)、Robert Shiller《Financial Markets (2011)》[第 5 講](https://oyc.yale.edu/economics/econ-252-11/lecture-5)、[第 10 講](https://oyc.yale.edu/economics/econ-252-11/lecture-10)、[第 11 講](https://oyc.yale.edu/economics/econ-252-11/lecture-11)。各剪一段、調整音量、照錄音修正稿子，並加上題目；這七段和它們的題目以同樣條款釋出
- 照片認字：[Tesseract.js](https://github.com/naptha/tesseract.js)，Apache 2.0。Word 檔：[mammoth.js](https://github.com/mwilliamson/mammoth.js)，BSD-2-Clause

- 發音：[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)，Apache 2.0
- 詞形變化：[engra](https://github.com/bonaysoft/engra)，MIT。字根的意思、拆解和聯想為這個 app 自行撰寫
- 部分配色：[Rosé Pine](https://github.com/rose-pine/rose-pine-palette)、[Catppuccin](https://github.com/catppuccin/catppuccin)、[Nord](https://github.com/nordtheme/nord)、[Gruvbox](https://github.com/morhetz/gruvbox)，MIT，顏色有調整
- 單字和文章旁的小圖：[Google Noto Emoji](https://github.com/googlefonts/noto-emoji)，Apache 2.0。關鍵字取自 [Emojibase](https://emojibase.dev/)，MIT
- 文法檢查：[Harper](https://github.com/automattic/harper)，Apache 2.0。在裝置上執行，不會上傳
- 看題本 PDF：[PDF.js](https://github.com/mozilla/pdf.js)，Apache 2.0
- 英文字型：[Newsreader](https://github.com/productiontype/Newsreader)、[Literata](https://github.com/googlefonts/literata)、[Lora](https://github.com/cyrealtype/Lora-Cyrillic)、[Nunito](https://github.com/googlefonts/nunito)、[Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next)，SIL OFL 1.1
- 英英字典：[Open English WordNet 2025](https://en-word.net/)，CC BY 4.0，取自 Princeton WordNet；`scripts/dictionary.mjs` 切成小檔，只收部分字義和例句
- 「讀、聽、寫」三個字：[霞鶩文楷 TC](https://github.com/lxgw/LxgwWenkaiTC)，SIL OFL 1.1
- 設定裡的山：[Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（Mapzen 整理，高度資料來自 NASA SRTM、USGS 等）算出的玉山稜線
- 震動節奏參考：[web-haptics](https://www.npmjs.com/package/web-haptics)，MIT
- 音效：[Cuelume](https://github.com/danielwh2/cuelume)，MIT；紙花：[canvas-confetti](https://github.com/catdad/canvas-confetti)，ISC
- 文章庫：VOA Learning English（公有領域）、Science Journal for Kids（CC BY）、Frontiers for Young Minds（CC BY 4.0）、Global Voices（CC BY 3.0）、Horizon Magazine（CC BY 4.0）、SciDev.Net（CC BY 3.0）、eLife（CC BY 4.0）。每篇附作者和原文連結，已略去圖片和參考文獻
- 單字等級：[The CEFR-J Wordlist Version 1.5](https://www.cefr-j.org/)（Compiled by Yukio Tono, Tokyo University of Foreign Studies）和 [Octanove Vocabulary Profile](https://github.com/openlanguageprofiles/olp-en-cefrj)（CC BY-SA 4.0）
- 示範卡的文字由本專案自行撰寫
