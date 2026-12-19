# 电子衣橱 · 明日穿搭（Open-Meteo 免 Key 版）

基于 [Lilemon516/wardrobe-pwa](https://github.com/Lilemon516/wardrobe-pwa) 修改。

## 功能
- 录入自己的衣服（拍照/相册/手动，自动分类），随时编辑、删除、回收箱恢复
- 今日穿搭：按实时天气 + 场景推荐
- **明日穿搭（新增）**：每晚到点（默认 20:00，可改）自动按**明日天气预报**生成 3 套穿搭并缓存，打开/回到前台触发，支持本地通知
- 天气：**Open-Meteo 免费天气，无需注册、无需 API Key**；支持城市名、经纬度或自动定位

## 使用
直接打开 <https://w2731691366.github.io/wardrobe-tomorrow/> ，或下载本仓库文件用浏览器打开 `index.html`。
手机 Chrome「添加到主屏幕」即可当 App 用，可离线（PWA 缓存）。

数据只存在你自己的浏览器/手机本地（IndexedDB），不会上传。衣服需要自己录入。

## 说明
- 天气服务：Open-Meteo（https://open-meteo.com），免费、免 Key、支持未来天气预报。
- PWA 无法在完全关闭时后台定时推送：到点后打开 App 或回到前台会生成并提醒。
- 原仓库无 LICENSE，公开发布前请尊重原作者权利。
