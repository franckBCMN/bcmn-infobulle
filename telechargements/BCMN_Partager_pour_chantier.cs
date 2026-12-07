// =====================================================================================
//  BCMN — Partager pour le chantier                                  Tekla Structures 2026
//  Exporte le modèle en IFC (IFC4, vue de référence) avec les jeux de propriétés BCMN
//  et le range pour BCMN Chantier :
//     OUI     = Exécution (bon pour exécution)  → dossier  Chantier suivi
//     NON     = Étude en cours                   → dossier  Chantier suivi\En cours d'étude
//  Le dossier « Chantier suivi » choisi la première fois est mémorisé pour le modèle
//  (fichier BCMN_Chantier_suivi.txt dans le dossier du modèle). Si c'est le dossier
//  synchronisé par Trimble Connect Sync, le fichier part tout seul dans le projet.
//  Le nom du fichier est toujours le même (<modèle>_EXE.ifc / <modèle>_ETUDE.ifc) :
//  Trimble Connect en fait une nouvelle version et les téléphones proposent « Mettre à jour ».
//  À copier dans le dossier des macros de modélisation (XS_MACRO_DIRECTORY\modeling).
//  Fait par : BCMN · Créé par : FMAN
// =====================================================================================
using System;
using System.IO;
using System.Threading;
using System.Collections.Generic;
using System.Windows.Forms;
using Tekla.Structures;
using Tekla.Structures.Model;
using Tekla.Structures.Model.Operations;

namespace Tekla.Technology.Akit.UserScript
{
    public class Script
    {
        // Fichier de jeux de propriétés IFC à utiliser (laisser vide = recherche automatique d'un fichier « BCMN* .xml »
        // puis « Default.xml » dans les dossiers AdditionalPSets du modèle, du projet et de l'entreprise).
        private const string PSETS_FORCE = "";
        private const string FICHIER_REGLAGE = "BCMN_Chantier_suivi.txt";
        private const string TITRE = "BCMN — Partager pour le chantier";

        public static void Run(Tekla.Technology.Akit.IScript akit)
        {
            try
            {
                Model modele = new Model();
                if (!modele.GetConnectionStatus()) { MessageBox.Show("Aucun modèle Tekla ouvert.", TITRE); return; }
                ModelInfo info = modele.GetInfo();
                string dossierModele = info.ModelPath;
                string nomModele = Path.GetFileNameWithoutExtension(info.ModelName);

                DialogResult choix = MessageBox.Show(
                    "Que partager avec le chantier ?\n\n" +
                    "OUI  =  EXÉCUTION (bon pour exécution)  →  Chantier suivi\n" +
                    "NON  =  ÉTUDE EN COURS (consultation)  →  Chantier suivi\\En cours d'étude\n" +
                    "ANNULER  =  rien\n\n" +
                    "Tout le modèle est exporté (IFC4).",
                    TITRE, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
                if (choix == DialogResult.Cancel) return;
                bool etude = (choix == DialogResult.No);

                // dossier « Chantier suivi » (mémorisé par modèle) ; Maj enfoncée au lancement = le rechoisir
                string dossierSuivi = LireReglage(dossierModele);
                if (dossierSuivi == null || !Directory.Exists(dossierSuivi) || (Control.ModifierKeys & Keys.Shift) == Keys.Shift)
                {
                    dossierSuivi = DemanderDossier("Choisissez le dossier « Chantier suivi » de l'affaire (de préférence le dossier synchronisé par Trimble Connect Sync).");
                    if (dossierSuivi == null) return;
                    EcrireReglage(dossierModele, dossierSuivi);
                }
                string cible = etude ? Path.Combine(dossierSuivi, "En cours d'étude") : dossierSuivi;
                Directory.CreateDirectory(cible);

                // export d'abord dans le dossier IFC du modèle (le dossier synchronisé ne voit qu'un fichier complet)
                string nomFichier = Propre(nomModele) + (etude ? "_ETUDE.ifc" : "_EXE.ifc");
                string dossierIfc = Path.Combine(dossierModele, "IFC");
                Directory.CreateDirectory(dossierIfc);
                string temporaire = Path.Combine(dossierIfc, nomFichier);
                if (File.Exists(temporaire)) File.Delete(temporaire);

                List<string> psets = ChercherPsets(dossierModele);
                Operation.IFCExportFlags drapeaux = new Operation.IFCExportFlags();
                drapeaux.IsLocationFromOrganizer = false;
                drapeaux.IsPoursEnabled = false;

                bool ok = Operation.CreateIFC4ExportFromAll(
                    temporaire,
                    Operation.IFCExportViewTypeEnum.REFERENCE_VIEW,
                    psets,
                    Operation.ExportBasePoint.GLOBAL,
                    "__Name__",
                    "ByObjectClass",
                    drapeaux,
                    string.Empty);

                if (!ok || !File.Exists(temporaire))
                {
                    MessageBox.Show("L'export IFC a échoué. Voir le journal de session de Tekla (Outils › Afficher le journal).", TITRE, MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }
                string final = Path.Combine(cible, nomFichier);
                File.Copy(temporaire, final, true);
                Journal(dossierModele, (etude ? "ÉTUDE" : "EXÉCUTION") + " → " + final);

                long taille = new FileInfo(final).Length;
                MessageBox.Show(
                    (etude ? "Étude en cours" : "Exécution") + " partagée pour le chantier.\n\n" +
                    final + "\n(" + (taille / 1048576.0).ToString("0.0") + " Mo)\n\n" +
                    (psets.Count == 0 ? "⚠ Aucun fichier de jeux de propriétés trouvé : repères / phases peuvent manquer.\nIndiquez-le dans PSETS_FORCE en tête de macro.\n\n" : "Propriétés : " + Path.GetFileName(psets[0]) + "\n\n") +
                    "Si ce dossier est synchronisé par Trimble Connect, le fichier arrive dans le projet\n" +
                    "et les téléphones proposent la nouvelle maquette à leur prochaine synchronisation.\n" +
                    "Sinon, déposez-le dans Trimble Connect › Chantier suivi" + (etude ? " › En cours d'étude." : "."),
                    TITRE, MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Erreur : " + ex.Message, TITRE, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        // ------------------------------------------------------------------ jeux de propriétés IFC
        private static List<string> ChercherPsets(string dossierModele)
        {
            List<string> res = new List<string>();
            if (PSETS_FORCE.Length > 0 && File.Exists(PSETS_FORCE)) { res.Add(PSETS_FORCE); return res; }
            List<string> racines = new List<string>();
            racines.Add(dossierModele);
            foreach (string opt in new string[] { "XS_PROJECT", "XS_FIRM", "XS_SYSTEM" })
            {
                string val = "";
                if (TeklaStructuresSettings.GetAdvancedOption(opt, ref val) && val != null)
                    foreach (string d in val.Split(';')) if (d.Trim().Length > 0) racines.Add(d.Trim());
            }
            string defaut = null;
            foreach (string r in racines)
            {
                foreach (string sous in new string[] { "AdditionalPSets", Path.Combine("IFC", "AdditionalPSets"), Path.Combine("General", "Shared", "IFC", "AdditionalPSets") })
                {
                    string d = Path.Combine(r, sous);
                    if (!Directory.Exists(d)) continue;
                    foreach (string f in Directory.GetFiles(d, "*.xml"))
                    {
                        string n = Path.GetFileNameWithoutExtension(f).ToUpperInvariant();
                        if (n.StartsWith("BCMN")) { res.Add(f); return res; }
                        if (defaut == null && n == "DEFAULT") defaut = f;
                    }
                }
            }
            if (defaut != null) res.Add(defaut);
            return res;
        }

        // ------------------------------------------------------------------ réglages et journal
        private static string LireReglage(string dossierModele)
        {
            string f = Path.Combine(dossierModele, FICHIER_REGLAGE);
            if (!File.Exists(f)) return null;
            string l = File.ReadAllText(f).Trim();
            return l.Length > 0 ? l : null;
        }
        private static void EcrireReglage(string dossierModele, string dossier)
        {
            File.WriteAllText(Path.Combine(dossierModele, FICHIER_REGLAGE), dossier);
        }
        private static void Journal(string dossierModele, string ligne)
        {
            try { File.AppendAllText(Path.Combine(dossierModele, "BCMN_Partages_chantier.log"), DateTime.Now.ToString("dd/MM/yyyy HH:mm") + "  " + Environment.UserName + "  " + ligne + Environment.NewLine); }
            catch (Exception) { }
        }
        private static string Propre(string nom)
        {
            foreach (char c in Path.GetInvalidFileNameChars()) nom = nom.Replace(c, '_');
            return nom.Trim().Length > 0 ? nom.Trim() : "Modele";
        }

        // ------------------------------------------------------------------ choix du dossier (fenêtre Windows dans un fil STA)
        private static string DemanderDossier(string texte)
        {
            string choisi = null;
            Thread t = new Thread(delegate ()
            {
                using (FolderBrowserDialog dlg = new FolderBrowserDialog())
                {
                    dlg.Description = texte;
                    dlg.ShowNewFolderButton = true;
                    if (dlg.ShowDialog() == DialogResult.OK) choisi = dlg.SelectedPath;
                }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join();
            return choisi;
        }
    }
}
