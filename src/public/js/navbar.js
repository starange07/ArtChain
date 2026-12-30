// Tải navbar dùng chung vào #navbar-placeholder, sau đó cập nhật trạng thái ví trên navbar
fetch('/views/partials/layout.html')
    .then((response) => response.text())
    .then((html) => {
        document.getElementById('navbar-placeholder').innerHTML = html;
        checkWalletConnection();
    })
    .catch((error) => console.error('Failed to load navbar:', error));
