set -eu
cd "$HOME"
mkdir project_catalog || exit 40
cd project_catalog
mkdir css js images catalog
touch style.css script.js photo1.jpg photo2.png photo3.gif index.html about.html contacts.html
mv style.css css/
mv script.js js/
mv photo* images/
mv *.html catalog/
cp images/photo1.jpg catalog/preview.jpg
