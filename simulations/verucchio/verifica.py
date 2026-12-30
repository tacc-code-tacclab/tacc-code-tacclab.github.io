"""Verucchio. Test a gruppi con etichette permutate.
Salvare contesti.csv accanto a questo file. Eseguire con Python 3 e NumPy.
Le righe sono ordinate per gruppo. La prima di ogni gruppo è il sito.
I dati arrotondati consentono di ripetere il test principale, senza coordinate
dei controlli. La selezione dei confronti precede questa fase.
"""
from pathlib import Path
from itertools import product
import csv
import numpy as np

def run(rows, columns):
    values = np.array([r[2:] for r in rows], float).reshape(4,10,11)[:,:,columns]
    labels = np.array(list(product(range(10), repeat=4)))
    positions = []
    for held in range(4):
        train = [i for i in range(4) if i != held]
        z = values / values[train].std(axis=(0,1))
        positive = z[train,labels[:,train]].mean(axis=1)
        negative = (z[train].sum(axis=(0,1)) - 3*positive)/27
        # La differenza fra le distanze quadratiche dai centroidi produce
        # lo stesso ordine di questo prodotto scalare.
        scores = (positive-negative) @ z[held].T
        own = scores[np.arange(len(labels)),labels[:,held]]
        positions.append(1 + (scores > own[:,None]+1e-9).sum(axis=1))
    ranks = np.array(positions).T
    wins = (10-ranks).sum(axis=1)
    print("Posizioni", ranks[0], "Confronti vinti",wins[0],"/ 36",
          "Permutazioni >= osservato",sum(wins >= wins[0]),"/",len(labels))

if __name__ == "__main__":
    with Path(__file__).with_name("contesti.csv").open(encoding="utf-8") as fp:
        reader=csv.reader(fp)
        next(reader)
        rows=list(reader)
    for label,columns in [("Insieme",slice(2,11)),("LiDAR",slice(2,6)),("Foto",slice(6,11))]:
        print(label)
        run(rows,columns)
