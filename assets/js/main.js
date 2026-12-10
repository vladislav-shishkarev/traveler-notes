document.documentElement.classList.add('js');

const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-navigation');

function closeMenu() {
  navigation.classList.remove('is-open');
}

menuButton.addEventListener('click', () => {
  navigation.classList.toggle('is-open');
});

navigation.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && navigation.classList.contains('is-open')) {
    closeMenu();
    menuButton.focus();
  }
});

const stickyHeader = document.querySelector('.has-sticky-header .site-header');
if (stickyHeader) {
  const updateScrollPadding = () => {
    document.documentElement.style.setProperty('--sticky-header-height', `${stickyHeader.offsetHeight}px`);
  };

  updateScrollPadding();
  new ResizeObserver(updateScrollPadding).observe(stickyHeader);
}

const backToTop = document.querySelector('.back-to-top');
if (backToTop) {
  const updateBackToTop = () => {
    backToTop.classList.toggle('is-visible', window.scrollY > 300);
  };

  window.addEventListener('scroll', updateBackToTop, { passive: true });
  window.addEventListener('pageshow', updateBackToTop);
  updateBackToTop();
}

const animationClip = document.querySelector('.animation-demo .clip');
if (animationClip) {
  animationClip.addEventListener('contextmenu', event => {
    event.preventDefault();
  });
}
