# Native Windows application

Win32 UI, Direct2D/D3D11 composition, PDFium/WIC/LunaSVG document rendering, and native video encoding.

Build recipe and dependencies: [docs/BUILD.md](../../docs/BUILD.md).
User guide: [docs/USER_GUIDE.md](../../docs/USER_GUIDE.md).
Redistribution notices: [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).

Run the single application executable at the portable package root. Keep its runtime/ and Licenses/ folders together.
H.264 prefers a supported hardware encoder and can fall back to software. No CUDA Toolkit installation is required.
ProRes 4444 provides true alpha and uses CPU compression.
