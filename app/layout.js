export const metadata = {
  title: "PyramidPay",
  description: "ネットワークビジネス報酬管理システム",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, padding: 0 }}>{children}</body>
    </html>
  );
}
