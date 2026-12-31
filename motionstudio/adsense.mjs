// Verification only. Never load Google's ad script or enable automatic placements here.
export function verification(value) {
    const raw = (value || '').trim();
    if (!raw) return null;
    const publisher = raw.replace(/^ca-/, '');
    if (!/^pub-[0-9]{16}$/.test(publisher) || /^pub-(0000000000000000|1234567890123456)$/.test(publisher)) {
        throw Error('Set ADSENSE_PUBLISHER_ID to your own pub- followed by 16 digits, or leave it unset.');
    }
    return {
        meta: '<meta name="google-adsense-account" content="ca-' + publisher + '">',
        record: 'google.com, ' + publisher + ', DIRECT, f08c47fec0942fa0\n'
    };
}

export function checkVerification(config, html, record) {
    const tags = html.match(/<meta name="google-adsense-account"[^>]*>/g) || [];
    if (!config) {
        if (tags.length || record !== null) throw Error('Unexpected AdSense verification files.');
        return;
    }
    if (tags.length !== 1 || tags[0] !== config.meta || !html.split('</head>')[0].includes(config.meta)
        || record !== config.record) throw Error('Check the homepage verification tag and ads.txt before deploying.');
}
