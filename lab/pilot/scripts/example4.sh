set -eu
cd "$HOME"
mkdir project_catalog || exit 40
cd ./project_catalog
mkdir css js images catalog .daymayr-photos
touch style.css script.js index.html about.html contacts.html
echo 'Зелёный пиджак' > photo1.jpg
echo 'Светлая рубашка' > photo2.png
echo 'Кашемировый шарф' > photo3.gif
mv style.css css/
mv script.js js/
mv photo* images/
mv *.html catalog/
cp images/photo1.jpg catalog/preview.jpg
