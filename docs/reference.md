# Reference and limitations

REA retained capture ev_56ec61d27cbaea19f1eb4c078379a2049044df5921f5fa44a3d7d40b3647b364 observed Access Denied at https://www.meesho.com/. The browser was terminated by the provider. No authenticated behavior or backend implementation was observed.

Read-only HTTP requests could retrieve public homepage and category HTML. scripts/collect-reference.mjs saves selected sample catalog data and public image assets. docs/asset-sources.json records each asset origin. These are reference assets for a local rebuild; replace them with owned/licensed assets before publishing.

Observed: wide search, profile/cart controls, category navigation, Smart Shopping hero, category thumbnails, product cards, rating badges, product galleries and size controls.

Design choices: wishlist route, local demo account flows, sample stock, guest/account cart merge, responsive mobile navigation, filter sidebar. These are implementations of the user's feature list, not claims about Meesho's private backend.

Local REA replay ev_8e9ccf48677bab3a8fd43137a2ccbe2a3d948d4a7f4309653366507ba63edb24 successfully loaded the reconstruction at http://127.0.0.1:5173/ and captured the header, category links, filter controls and twelve initial product cards. This establishes one local render, not interaction equivalence. The complete source/local evidence bundle is saved in docs/rea-reference-evidence.json; retained investigation state was cleared after saving.
