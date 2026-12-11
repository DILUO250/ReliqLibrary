export type DepartmentId = 'turris' | 'armarium' | 'collegium' | 'director'

export type PermissionLevel = 'A' | 'B' | 'C' | 'D'

export type AnomalyLevel = 'safe' | 'euclid' | 'keter'

export type AnomalySubLevel =
  | 'safe-stable'
  | 'safe-neutralized'
  | 'safe-explained'
  | 'euclid-mystery'
  | 'euclid-thaumiel'
  | 'keter-zayin'
  | 'keter-teth'
  | 'keter-he'
  | 'keter-waw'
  | 'keter-aleph'

export type AnomalyStatus =
  | 'discovered'
  | 'assessing'
  | 'contained'
  | 'researching'
  | 'extracted'
  | 'neutralized'
  | 'escaped'

export type SpaceLevel = 'safe' | 'euclid' | 'keter'

export type SpaceSubLevel =
  | 'safe-logos'
  | 'safe-neutralized'
  | 'safe-soma'
  | 'euclid-nexus'
  | 'euclid-thaumiel'
  | 'keter-naama'
  | 'keter-tg'
  | 'keter-golach'
  | 'keter-exe'
  | 'keter-samael'

export type SpaceStatus = 'discovered' | 'assessing' | 'controlled' | 'harvesting' | 'breached'

export type RepositoryType = 'entity' | 'life' | 'nature' | 'page'

export type PageType = 'combat' | 'abnormality' | 'ego'

export type CardType = 'tool' | 'trinket' | 'consumable' | 'skill' | 'tag'

export type PackType = 'standard' | 'advanced' | 'special'

export type GuestStatus = 'invited' | 'receiving' | 'converted' | 'survived' | 'withdrawn'

export type FactionType = 'hostile' | 'neutral' | 'special'

export type CorePageColor = 'red' | 'blue' | 'green' | 'gold' | 'neutral'

export type BattleSystemId = 'base' | 'lob' | 'pkm' | 'rhd'

export type ResistValue = 0.5 | 1.0 | 1.5

export interface ResistProfile {
  slash: ResistValue
  pierce: ResistValue
  strike: ResistValue
}

export interface ResistSet {
  physic: ResistProfile
  chaos: ResistProfile
}
