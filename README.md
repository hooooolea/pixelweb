<h1 align="center">像素画工坊</h1>

<p align="center">图片转像素画 · 拼豆图纸生成器 · 纯本地处理</p>

<p align="center">
  <a href="https://ejuerz.com/pixelweb/"><b>在线使用（免费，无需注册）</b></a>
  ·
  <a href="README-en.md">English</a>
</p>

<p align="center">
  <img src="screenshot-light.png" width="48%" />
  &nbsp;
  <img src="screenshot-dark.png" width="48%" />
</p>

## 核心功能

- 上传任意图片，一键转为像素画
- 8 种调色板：拼豆 MARD（290 色）/ 拼豆 Perler / 自动提取 / Game Boy / NES / 灰阶 / 复古棕褐 / 蒸汽波
- 像素块 2px–64px 可调
- Floyd–Steinberg 抖动纹理
- 像素网格线覆盖
- 深色 / 浅色主题切换，自动记忆
- 纯本地处理，图片不上传任何服务器
- 导出 PNG（1x / 2x / 4x）
- 文字模式：输入文字直接生成像素字，6 种配色

## 拼豆模式

选择 **拼豆 MARD** 或 **拼豆 Perler** 调色板后可用以下功能。MARD 色卡数据来自开源项目 [maxcleme/beadcolors](https://github.com/maxcleme/beadcolors)（MIT），屏幕色值为社区采样参考，实物以色卡为准：

- **珠子数量统计** — 自动计算每种颜色需要多少颗珠子，附带百分比
- **限定用色** — 拖滑块限制颜色数量，手头只有几色也能拼
- **缺色替换** — 每种颜色标注最接近的替代色，缺货不慌
- **底板预览** — 叠加 29×29 标准拼豆底板网格，显示板位坐标
- **色号标注** — 每格叠加真实品牌色号（如 MARD 的 A1、B12），深浅色自动切换黑白字
- **图纸宽度按格数选** — 29 格一块底板，1–4 板快捷档位
- **完整图纸导出** — 一张 PNG 包含色号网格 + 图例 + 每色豆量清单，照着摆、照着买
- **主导色采样** — 每格取出现最多的颜色，边缘不混黑边
- **裁剪与去背景** — 常用比例中心裁剪，纯色背景一键去除

## 技术栈

React 19 + TypeScript / Vite 7 / Tailwind CSS 3 + shadcn/ui / lucide-react / Floyd–Steinberg 抖动 + 中位切分颜色量化

## 本地开发

```bash
git clone https://github.com/hooooolea/pixelweb.git
cd pixelweb
npm install
npm run dev    # → http://localhost:3000
npm run build  # → dist/
```

## 双语与 Google AdSense 接入

- 中英双语单页：`?lang=en` 英文版（默认 Perler 色卡）、`?lang=zh` 中文版（默认 MARD），
  无参数时按 localStorage 已存选择、再按浏览器语言判定；顶栏按钮可切换并记住选择。
- 色卡：MARD 290 / Perler 103 / Hama 91 / Artkal S 198，数据来自
  [maxcleme/beadcolors](https://github.com/maxcleme/beadcolors)（MIT），纯透明色不参与匹配。
- AdSense 审核需要的 About / Privacy / Contact 段落与英文 Guide、FAQ 已在页面底部
  （锚点 `#about` `#privacy` `#contact` `#guide`）。隐私政策已如实写明本地处理、
  localStorage，以及启用 AdSense 后 Google 可能使用 Cookie。

拿到发布商 ID 后接入（两步，缺一不可）：

1. 把 `index.html` 里注释掉的 AdSense script 取消注释，`ca-pub-XXXXXXXXXXXXXXXX`
   换成真实发布商 ID；广告位单元代码按 AdSense 后台生成的片段放进页面。
2. 在**根域名**放 `ads.txt`（一行 `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`）。
   本站部署在 ejuerz.com/pixelweb/ 下，ads.txt 必须放在 ejuerz.com 根目录，
   即 skill-saas 仓库的 `public/ads.txt`，放进 pixelweb 目录无效。

注册 AdSense、身份验证与收款设置需站长本人完成；切勿填假发布商 ID。

## License

[MIT](LICENSE) · Made by [ejuer](https://ejuerz.com)
