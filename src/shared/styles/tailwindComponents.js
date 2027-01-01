import { styled } from 'styled-components'

const utilities = {
  flex: 'flex',
  flexWrap: 'flex flex-wrap',
  flexWrapGap2: 'flex flex-wrap gap-2',
  flexWrapCenterBetweenGap3: 'flex flex-wrap items-center justify-between gap-3',
  flexGap2Center: 'flex gap-2 items-center',
  flexCenter: 'flex items-center',
  flexCenterWrapGap4: 'flex items-center flex-wrap gap-4',
  flexCenterGap2: 'flex items-center gap-2',
  flexCenterGap3: 'flex items-center gap-3',
  flexCenterBetween: 'flex items-center justify-between',
  flexCenterBetweenWrapGap2: 'flex items-center justify-between flex-wrap gap-2',
  flexCenterBetweenWrapGap4: 'flex items-center justify-between flex-wrap gap-4',
  flexCenterBetweenGap2: 'flex items-center justify-between gap-2',
  flexCenterCenterGap2: 'flex items-center justify-center gap-2',
  flexCenterRelativeIsolate: 'flex items-center relative isolate',
  flexStartGap2: 'flex items-start gap-2',
  flexEnd: 'flex justify-end',
  flexEndGap3: 'flex justify-end gap-3',
  gridCols2: 'grid grid-cols-2',
  gridCols4: 'grid grid-cols-4',
  gridCols5: 'grid grid-cols-5',
  grow: 'grow',
  inlineFlexCenterGap2: 'inline-flex items-center gap-2',
  relative: 'relative',
  fullWidth: 'w-full',
}

export const TailwindElement = styled.div.attrs(({ $variant }) => ({
  className: utilities[$variant],
}))``
