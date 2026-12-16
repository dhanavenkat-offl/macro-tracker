const fs = require('fs');
let c = fs.readFileSync('index.html', 'utf8');
const idx = c.indexOf('<!-- ABOUT/CONTACT MODAL -->');
if (idx !== -1) {
  c = c.substring(0, idx) + `    <!-- ABOUT/CONTACT MODAL -->
    <div id="infoModal" class="modal-backdrop hidden">
      <div class="modal-sheet info-modal-sheet" style="max-height:85vh; display:flex; flex-direction:column; padding: 24px; border-radius: 24px; margin: auto; max-width: 420px; width: 90%;">
        <div class="modal-header" style="margin-bottom: 20px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h2 class="modal-food-name" id="infoModalTitle">Info</h2>
            <p class="modal-food-desc" id="infoModalSub">Details</p>
          </div>
          <button class="modal-close" onclick="closeInfoModal()">
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" class="svg-icon"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div id="infoModalContent" style="flex:1; overflow-y:auto; padding-right:4px;">
        </div>
      </div>
    </div>

    <!-- TOAST -->
    <div id="toast" class="toast hidden"></div>

  </div>

  <script src="script.js?v=2.7.3" defer></script>
</body>
</html>
`;
  fs.writeFileSync('index.html', c);
  console.log('Fixed index.html!');
} else {
  console.log('Marker not found');
}
