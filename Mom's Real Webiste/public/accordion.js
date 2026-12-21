// Accordion functionality for Camp Info page
document.addEventListener('DOMContentLoaded', function(){ 
    const accordion = document.querySelector('.accordion');
    
    if (!accordion) {
        console.error('Accordion element not found');
        return;
    }
    
    const items = accordion.querySelectorAll('.accordion-item');
    console.log('✓ Found', items.length, 'accordion items');
    
    items.forEach((item, index) => {
        const header = item.querySelector('.accordion-header');
        const panel = item.querySelector('.accordion-panel');
        
        if (!header || !panel) {
            console.warn('Item', index, 'missing header or panel');
            return;
        }
        
        // Single click handler on header that works for any click within it
        header.addEventListener('click', function(e) {
            const isOpen = panel.classList.contains('open');
            
            // Close ALL accordion panels
            accordion.querySelectorAll('.accordion-panel').forEach(p => {
                p.classList.remove('open');
            });
            
            // Open this panel if it was closed
            if (!isOpen) {
                panel.classList.add('open');
            }
        });
    });
});
