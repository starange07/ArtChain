function isSvg(buffer) {
    let text = buffer.toString('utf-8').replace(/^\uFEFF/, '').trimStart();

    // Bỏ qua khai báo XML, comment và DOCTYPE đứng trước thẻ gốc
    while (text.startsWith('<?') || text.startsWith('<!')) {
        let end = '>';
        if (text.startsWith('<?')) end = '?>';
        else if (text.startsWith('<!--')) end = '-->';
        else if (/^<!DOCTYPE[^>[]*\[/i.test(text)) end = ']>';

        const index = text.indexOf(end);
        if (index === -1) return false;
        text = text.slice(index + end.length).trimStart();
    }
    return /^<svg[\s>/]/i.test(text);
}

/** Loại ảnh xác định từ nội dung file, hoặc null nếu không phải loại được hỗ trợ. */
export function detectImageType(buffer) {
    const header = buffer.toString('latin1', 0, 12);
    if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'image/gif';
    if (header.startsWith('RIFF') && header.endsWith('WEBP')) return 'image/webp';
    return isSvg(buffer) ? 'image/svg+xml' : null;
}
