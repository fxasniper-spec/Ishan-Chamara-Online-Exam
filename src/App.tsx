/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export default function App() {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  params.set('v', '20261204d');
  const portalSrc = `./portal/index.html?${params.toString()}`;

  return (
    <main className="w-full h-screen h-[100dvh] overflow-hidden bg-white">
      <iframe
        title="Ishan Chamara Academic & Exam Portal"
        src={portalSrc}
        className="w-full h-full border-0 block"
      />
    </main>
  );
}
