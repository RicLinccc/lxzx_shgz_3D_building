# 灵溪中学 · 三禾高中 3D 校园 2.5

双击 `index.html` 即可离线浏览。也可以只将这个文件上传至静态网站。使用支持 WebGL 2 的浏览器，开启硬件加速。

左键拖动旋转、右键拖动平移、滚轮缩放、双击复位。触屏可单指旋转、双指平移和缩放。点击地标或底部按钮聚焦；右上角可切换正俯视、地标和全屏。

`src/campus.js` 的平面坐标按参考卫星图的像素定位，向右和向下为正，并非米制测量。建筑层数、立面、校门造型、场地细节和绿化为参考航拍后的示意。`src/main.js` 管理相机、标签和交互；`src/template.html` 定义界面。暂不含室内、第一人称漫游和自动航拍。

2.5 在 v2.4 基础上补了宿舍楼间三座二层连廊、南立面凹进式开敞外廊、楼名字牌（和美楼/明德楼/和雅楼）、报告厅屋面草坪字，以及体育馆南侧和荷花池东岸的白色棚架；荷花池南侧沿用既有车棚。

## 开发

```powershell
npm ci          # 安装依赖
npm run dev     # 监听 src/ 自动重建，并预览 http://127.0.0.1:5173
npm run build   # 只生成单文件 index.html
npm run shots   # 8 个机位截图到 .qa/angles/，用于改动前后对比
npm run perf    # 采样 draw call / 三角形 / 首屏耗时
```

改代码只改 `src/`，`index.html` 是构建产物。接手说明、坐标系、已知问题和路线图见 [docs/HANDOVER.md](docs/HANDOVER.md)；卫星图/航拍视频核对记录见 [docs/reference/REFERENCE.md](docs/reference/REFERENCE.md)。

页面不访问第三方资源。
