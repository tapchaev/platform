// Считает, сколько работ видно на странице.
const works = document.querySelectorAll('#projects li').length
document.querySelector('#count').textContent = 'Работ на странице: ' + works
