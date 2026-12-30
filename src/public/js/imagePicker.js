const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // Khớp với giới hạn ở src/middleware/upload.js
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

/** Gắn chọn file, kéo thả và xem trước ảnh cho một khung upload. */
function setupImagePicker({ dropZoneId, inputId, previewId, previewContainerId, onSelect }) {
    const dropZone = document.getElementById(dropZoneId);
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    const previewContainer = document.getElementById(previewContainerId);

    function clear() {
        input.value = '';
        preview.src = '';
        previewContainer.classList.add('hidden');
    }

    function showSelectedFile() {
        const file = input.files[0];
        if (!file) return clear();

        if (!IMAGE_TYPES.includes(file.type)) {
            alert('Please choose an image file (PNG, JPG, WEBP, GIF, SVG).');
            return clear();
        }
        if (file.size > MAX_IMAGE_SIZE) {
            alert('The image is larger than 10MB. Please choose a smaller file.');
            return clear();
        }

        const reader = new FileReader();
        reader.onload = () => {
            preview.src = reader.result;
            previewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
        if (onSelect) onSelect(file);
    }

    dropZone.addEventListener('click', (event) => {
        if (event.target !== input) input.click();
    });
    input.addEventListener('change', showSelectedFile);

    dropZone.addEventListener('dragover', (event) => {
        event.preventDefault();
        dropZone.classList.add('border-indigo-500');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-indigo-500'));
    dropZone.addEventListener('drop', (event) => {
        event.preventDefault();
        dropZone.classList.remove('border-indigo-500');
        if (event.dataTransfer.files.length === 0) return;
        input.files = event.dataTransfer.files;
        showSelectedFile();
    });
}
