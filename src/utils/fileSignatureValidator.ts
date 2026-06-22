/**
 * Reads the first N bytes of a file and returns them as a uppercase Hex string.
 */
function readHeaderHex(file: File, bytesCount: number): Promise<string> {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = (e) => {
            if (!e.target || !e.target.result) {
                resolve('');
                return;
            }
            const arr = new Uint8Array(e.target.result as ArrayBuffer);
            let hex = '';
            for (let i = 0; i < arr.length; i++) {
                hex += arr[i].toString(16).padStart(2, '0').toUpperCase();
            }
            resolve(hex);
        };
        reader.readAsArrayBuffer(file.slice(0, bytesCount));
    });
}

/**
 * Validates if the file content matches common image file signatures.
 * Supported: PNG, JPEG, GIF, WebP.
 */
export async function validateImageSignature(file: File): Promise<boolean> {
    // Read the first 12 bytes
    const hex = await readHeaderHex(file, 12);
    if (!hex || hex.length < 6) return false;

    // 1. PNG Signature: 89504E470D0A1A0A
    if (hex.startsWith('89504E470D0A1A0A')) {
        return true;
    }

    // 2. JPEG/JPG Signature: FFD8FF
    if (hex.startsWith('FFD8FF')) {
        return true;
    }

    // 3. GIF Signature: 474946383761 (GIF87a) or 474946383961 (GIF89a)
    if (hex.startsWith('474946383761') || hex.startsWith('474946383961')) {
        return true;
    }

    // 4. WebP Signature: Starts with RIFF (52494646) and has WEBP (57454250) at offset 8
    // Byte offset 8 = Hex offset 16 (since each byte is 2 hex chars)
    if (hex.startsWith('52494646') && hex.substring(16, 24) === '57454250') {
        return true;
    }

    return false;
}

/**
 * Validates if the file content matches the expected document signatures.
 * Supported extensions: pdf, docx, xlsx, csv.
 */
export async function validateDocumentSignature(file: File, expectedExtension: string): Promise<boolean> {
    const ext = expectedExtension.toLowerCase();

    // ── PDF ──────────────────────────────────────────────────────────
    if (ext === 'pdf') {
        const hex = await readHeaderHex(file, 4);
        // PDF magic bytes: %PDF (25 50 44 46)
        return hex === '25504446';
    }

    // ── DOCX / XLSX (ZIP format files) ────────────────────────────────
    if (ext === 'docx' || ext === 'xlsx') {
        const hex = await readHeaderHex(file, 4);
        // ZIP magic bytes: PK\x03\x04 (50 4B 03 04)
        return hex === '504B0304';
    }

    // ── CSV (Text-based validation) ──────────────────────────────────
    if (ext === 'csv') {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = (e) => {
                if (!e.target || !e.target.result) {
                    resolve(false);
                    return;
                }
                const arr = new Uint8Array(e.target.result as ArrayBuffer);
                // Search for binary null byte (0x00) in the first 1024 bytes.
                // Text files should not contain null bytes.
                for (let i = 0; i < arr.length; i++) {
                    if (arr[i] === 0) {
                        resolve(false);
                        return;
                    }
                }
                resolve(true);
            };
            // Read first 1024 bytes to check for binary signature
            reader.readAsArrayBuffer(file.slice(0, 1024));
        });
    }

    return false;
}
