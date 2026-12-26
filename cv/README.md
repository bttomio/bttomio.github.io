# My CV

The entries are kept in two spreadsheets. R reads them and builds the web page and the PDF with [pagedown](https://github.com/rstudio/pagedown).

## How to update

1. Edit `data/cv_entries.xlsx` (education, jobs, knowledge sharing) or `data/pubs.xlsx` (papers, conferences, book chapter).
2. Open `index.Rmd` in RStudio and click **Knit**. This rebuilds the web page (`index.html`) and the PDF for download (`../CV_PDF/bttomio.pdf`).
3. Commit and push. GitHub then publishes the new version by itself.

The CV shows the first five papers and the first three conferences, following the `order` column of `data/pubs.xlsx`.

Knit needs Chrome and the R packages `pagedown`, `dplyr`, `readxl` and `knitr`. The fonts and icons are in `fonts/`.

Based on the CV by Daniel Anderson (MIT licence, see `LICENSE`).
